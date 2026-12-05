import { lstatSync, readFileSync, realpathSync, statSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { DrawSourceError } from "../source/index.js";
import { hasErrorCode } from "./errors.js";

/** Conventional library paths discovered automatically when present on disk. */
export const PROJECT_CONVENTION_LIBRARY_DIR = join(".locus", "draw", "library");
export const USER_CONVENTION_LIBRARY_DIR = join(".locus-draw", "library");
export const LIBRARY_MANIFEST_FILENAME = "library.json";

export const LIBRARY_COMPONENT_KINDS = Object.freeze([
  "card",
  "connector",
  "frame",
  "composite",
  "helper",
] as const);
export type LibraryComponentKind = (typeof LIBRARY_COMPONENT_KINDS)[number];

export const LIBRARY_COMPONENT_STYLES = Object.freeze(["function", "class"] as const);
export type LibraryComponentStyle = (typeof LIBRARY_COMPONENT_STYLES)[number];

export type LibraryFormat = "manifest-v1" | "legacy-file";
export type LibraryDiscovery = "explicit" | "convention";

const MANIFEST_TOP_KEYS = new Set([
  "schemaVersion",
  "name",
  "version",
  "description",
  "guidance",
  "packs",
  "themes",
  "components",
  "examples",
]);
const PACK_KEYS = new Set(["name", "path"]);
const THEME_KEYS = new Set(["name", "module", "export", "summary"]);
const COMPONENT_KEYS = new Set([
  "name",
  "kind",
  "module",
  "export",
  "style",
  "summary",
  "props",
  "returns",
]);
const PROP_KEYS = new Set(["name", "type", "required", "default", "description"]);
const EXAMPLE_KEYS = new Set(["name", "path", "summary"]);
const RESERVED_PACK_NAMES = new Set(["core", "trading", "general", "tech", "all"]);
const SLUG_PATTERN = /^[a-z0-9][a-z0-9_-]*$/;
const LEGACY_FILE_EXTENSIONS = new Set([".mjs", ".js", ".cjs", ".ts", ".mts", ".cts", ".md"]);

export interface LibraryManifestPack {
  name: string;
  path: string;
  dir: string;
}

export interface LibraryManifestTheme {
  name: string;
  module: string;
  modulePath: string;
  export: string;
  summary?: string;
}

export interface LibraryComponentProp {
  name: string;
  type?: string;
  required?: boolean;
  default?: string | number | boolean | null;
  description?: string;
}

export interface LibraryManifestComponent {
  name: string;
  kind: LibraryComponentKind;
  module: string;
  modulePath: string;
  export: string;
  style: LibraryComponentStyle;
  summary: string;
  props?: LibraryComponentProp[];
  returns?: string;
}

export interface LibraryManifestExample {
  name: string;
  path: string;
  relativePath: string;
  summary?: string;
}

export interface ParsedLibraryManifest {
  schemaVersion: 1;
  name: string;
  version?: string;
  description?: string;
  rootDir: string;
  manifestPath: string;
  guidance?: string;
  guidancePath?: string;
  packs: LibraryManifestPack[];
  themes: LibraryManifestTheme[];
  components: LibraryManifestComponent[];
  examples: LibraryManifestExample[];
}

export interface LibraryListItem {
  name: string;
  manifestName?: string;
  format: LibraryFormat;
  source: "project" | "user";
  discovery: LibraryDiscovery;
  profilePath?: string;
  file?: string;
  rootDir?: string;
  manifestPath?: string;
  guidancePath?: string;
  version?: string;
  description?: string;
  packNames?: string[];
  componentCount?: number;
  themeCount?: number;
}

export interface LibraryDetail {
  name: string;
  manifestName?: string;
  format: LibraryFormat;
  source: "project" | "user";
  discovery: LibraryDiscovery;
  profilePath?: string;
  file?: string;
  rootDir?: string;
  manifestPath?: string;
  guidancePath?: string;
  version?: string;
  description?: string;
  packs: Array<{ name: string; dir: string }>;
  themes: Array<{ name: string; modulePath: string; export: string; summary?: string }>;
  components: Array<{
    name: string;
    kind: LibraryComponentKind;
    modulePath: string;
    export: string;
    style: LibraryComponentStyle;
    summary: string;
    props?: LibraryComponentProp[];
    returns?: string;
  }>;
  examples: Array<{ name: string; path: string; summary?: string }>;
}

const fail = (code: string, path: string, message: string, sourcePath?: string) =>
  new DrawSourceError([{ code, path, message, severity: "error", ...(sourcePath ? { sourcePath } : {}) }]);

const escapePointerToken = (token: string) => token.replaceAll("~", "~0").replaceAll("/", "~1");
const pointer = (...tokens: Array<string | number>) =>
  `/${tokens.map((t) => escapePointerToken(String(t))).join("/")}`;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function assertAllowedKeys(
  record: Record<string, unknown>,
  allowed: ReadonlySet<string>,
  baseTokens: Array<string | number>,
  sourcePath: string,
  contextLabel: string,
): void {
  for (const key of Object.keys(record)) {
    if (!allowed.has(key)) {
      throw fail(
        "LIBRARY_INVALID",
        pointer(...baseTokens, key),
        `Unknown key ${JSON.stringify(key)} in ${contextLabel}; allowed keys are ${[...allowed].join(", ")}.`,
        sourcePath,
      );
    }
  }
}

function readNonEmptyString(
  value: unknown,
  pointerPath: string,
  sourcePath: string,
  label: string,
  maxLength?: number,
): string {
  if (typeof value !== "string" || value.trim().length === 0 || value.includes("\0")) {
    throw fail("LIBRARY_INVALID", pointerPath, `${label} must be a non-empty string.`, sourcePath);
  }
  if (maxLength !== undefined && value.length > maxLength) {
    throw fail(
      "LIBRARY_INVALID",
      pointerPath,
      `${label} must be at most ${maxLength} characters (got ${value.length}).`,
      sourcePath,
    );
  }
  return value;
}

const WINDOWS_DRIVE_PREFIX = /^[A-Za-z]:/;

/**
 * Validate a manifest-declared relative path using a host-independent portable
 * forward-slash grammar BEFORE touching the host filesystem:
 * - Rejects leading `/` or `\`, UNC paths, Windows drive prefixes (`C:...`),
 *   home prefixes (`~`, `~/`, `~\`), and any `..` traversal escaping root
 *   (whether separated by `/` or `\`) with `LIBRARY_PATH_ESCAPE`.
 * - Rejects remaining backslashes with `LIBRARY_INVALID` so manifests stay
 *   portable across POSIX and Windows.
 */
export function parsePortableManifestPath(
  rawRelPath: unknown,
  pointerPath: string,
  sourcePath: string,
  label: string,
): { relativePath: string; segments: string[] } {
  const relPath = readNonEmptyString(rawRelPath, pointerPath, sourcePath, label);
  if (
    relPath === "~" ||
    relPath.startsWith("~/") ||
    relPath.startsWith("~\\") ||
    relPath.startsWith("/") ||
    relPath.startsWith("\\") ||
    WINDOWS_DRIVE_PREFIX.test(relPath)
  ) {
    throw fail(
      "LIBRARY_PATH_ESCAPE",
      pointerPath,
      `${label} must be a relative path inside the library root (got ${JSON.stringify(relPath)}).`,
      sourcePath,
    );
  }

  // Check traversal depth across both `/` and `\` so Windows-style `..\outside`
  // escapes fail consistently with LIBRARY_PATH_ESCAPE on POSIX too.
  const normalizedForTraversal = relPath.replaceAll("\\", "/");
  let depth = 0;
  const segments: string[] = [];
  for (const part of normalizedForTraversal.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") {
      depth -= 1;
      if (depth < 0) {
        throw fail(
          "LIBRARY_PATH_ESCAPE",
          pointerPath,
          `${label} ${JSON.stringify(relPath)} escapes the library root directory.`,
          sourcePath,
        );
      }
      segments.pop();
      continue;
    }
    depth += 1;
    segments.push(part);
  }

  if (relPath.includes("\\")) {
    throw fail(
      "LIBRARY_INVALID",
      pointerPath,
      `${label} ${JSON.stringify(relPath)} must use portable forward slashes ('/').`,
      sourcePath,
    );
  }

  if (segments.length === 0) {
    throw fail(
      "LIBRARY_INVALID",
      pointerPath,
      `${label} must name a target inside the library root (got ${JSON.stringify(relPath)}).`,
      sourcePath,
    );
  }

  return { relativePath: relPath, segments };
}

function isInsideCanonicalRoot(realRoot: string, realTarget: string): boolean {
  const rel = relative(realRoot, realTarget);
  return rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

function resolveInsideRoot(
  rootDir: string,
  realRoot: string,
  rawRelPath: unknown,
  pointerPath: string,
  sourcePath: string,
  expectedKind: "file" | "dir",
  label: string,
): { relativePath: string; resolvedPath: string } {
  const { relativePath: relPath, segments } = parsePortableManifestPath(
    rawRelPath,
    pointerPath,
    sourcePath,
    label,
  );
  const resolvedPath = resolve(rootDir, ...segments);
  if (!isInsideCanonicalRoot(rootDir, resolvedPath)) {
    throw fail(
      "LIBRARY_PATH_ESCAPE",
      pointerPath,
      `${label} ${JSON.stringify(relPath)} escapes the library root directory.`,
      sourcePath,
    );
  }

  let info;
  try {
    info = statSync(resolvedPath);
  } catch (error) {
    if (hasErrorCode(error, "ENOENT") || hasErrorCode(error, "ENOTDIR")) {
      throw fail(
        "LIBRARY_TARGET_MISSING",
        pointerPath,
        `${label} target ${JSON.stringify(relPath)} does not exist on disk.`,
        sourcePath,
      );
    }
    throw fail(
      "LIBRARY_TARGET_MISSING",
      pointerPath,
      `${label} target ${JSON.stringify(relPath)} cannot be read: ${error instanceof Error ? error.message : String(error)}`,
      sourcePath,
    );
  }

  let realTarget: string;
  try {
    realTarget = realpathSync(resolvedPath);
  } catch {
    throw fail(
      "LIBRARY_TARGET_MISSING",
      pointerPath,
      `${label} target ${JSON.stringify(relPath)} cannot be resolved.`,
      sourcePath,
    );
  }
  if (!isInsideCanonicalRoot(realRoot, realTarget)) {
    throw fail(
      "LIBRARY_PATH_ESCAPE",
      pointerPath,
      `${label} ${JSON.stringify(relPath)} resolves outside the library root directory.`,
      sourcePath,
    );
  }

  if (expectedKind === "file" && !info.isFile()) {
    throw fail(
      "LIBRARY_TARGET_MISSING",
      pointerPath,
      `${label} target ${JSON.stringify(relPath)} must be a regular file.`,
      sourcePath,
    );
  }
  if (expectedKind === "dir" && !info.isDirectory()) {
    throw fail(
      "LIBRARY_TARGET_MISSING",
      pointerPath,
      `${label} target ${JSON.stringify(relPath)} must be a directory.`,
      sourcePath,
    );
  }

  return { relativePath: relPath, resolvedPath };
}

function parseProps(raw: unknown, baseTokens: Array<string | number>, sourcePath: string): LibraryComponentProp[] {
  if (!Array.isArray(raw)) {
    throw fail("LIBRARY_INVALID", pointer(...baseTokens), "component props must be an array.", sourcePath);
  }
  const seen = new Set<string>();
  const props: LibraryComponentProp[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    const itemTokens = [...baseTokens, i];
    if (typeof item === "string") {
      const name = readNonEmptyString(item, pointer(...itemTokens), sourcePath, "prop name");
      if (seen.has(name)) {
        throw fail("LIBRARY_INVALID", pointer(...itemTokens), `Duplicate prop name ${JSON.stringify(name)}.`, sourcePath);
      }
      seen.add(name);
      props.push({ name });
      continue;
    }
    if (!isPlainObject(item)) {
      throw fail(
        "LIBRARY_INVALID",
        pointer(...itemTokens),
        "Each prop must be a string or an object with a name field.",
        sourcePath,
      );
    }
    assertAllowedKeys(item, PROP_KEYS, itemTokens, sourcePath, "component prop");
    const name = readNonEmptyString(item.name, pointer(...itemTokens, "name"), sourcePath, "prop name");
    if (seen.has(name)) {
      throw fail(
        "LIBRARY_INVALID",
        pointer(...itemTokens, "name"),
        `Duplicate prop name ${JSON.stringify(name)}.`,
        sourcePath,
      );
    }
    seen.add(name);

    const parsed: LibraryComponentProp = { name };
    if (Object.hasOwn(item, "type")) {
      parsed.type = readNonEmptyString(item.type, pointer(...itemTokens, "type"), sourcePath, "prop type");
    }
    if (Object.hasOwn(item, "required")) {
      if (typeof item.required !== "boolean") {
        throw fail("LIBRARY_INVALID", pointer(...itemTokens, "required"), "prop required must be a boolean.", sourcePath);
      }
      parsed.required = item.required;
    }
    if (Object.hasOwn(item, "default")) {
      const def = item.default;
      if (
        def !== null &&
        typeof def !== "string" &&
        typeof def !== "number" &&
        typeof def !== "boolean"
      ) {
        throw fail(
          "LIBRARY_INVALID",
          pointer(...itemTokens, "default"),
          "prop default must be a string, number, boolean, or null.",
          sourcePath,
        );
      }
      parsed.default = def;
    }
    if (Object.hasOwn(item, "description")) {
      parsed.description = readNonEmptyString(
        item.description,
        pointer(...itemTokens, "description"),
        sourcePath,
        "prop description",
      );
    }
    props.push(parsed);
  }
  return props;
}

/**
 * Detect whether a resolved library target path looks like a legacy loose file
 * (e.g. `.mjs`, `.js`, `.ts`, `.md`) rather than a structured library directory
 * or `library.json` manifest.
 */
export function isLegacyLooseLibraryPath(resolvedPath: string): boolean {
  const base = basename(resolvedPath).toLowerCase();
  if (base === LIBRARY_MANIFEST_FILENAME) {
    return false;
  }
  try {
    const info = statSync(resolvedPath);
    if (info.isDirectory()) {
      return false;
    }
    if (info.isFile()) {
      return true;
    }
  } catch {
    // Path does not exist yet: classify by file extension so legacy settings
    // tests pointing to not-yet-created .mjs/.md files stay compatible.
  }
  const dot = base.lastIndexOf(".");
  if (dot <= 0) {
    return false;
  }
  return LEGACY_FILE_EXTENSIONS.has(base.slice(dot));
}

/**
 * Resolve a directory or explicit `library.json` path into its `{ rootDir, manifestPath }`.
 */
export function resolveLibraryManifestLocation(targetPath: string): {
  rootDir: string;
  manifestPath: string;
} {
  const abs = resolve(targetPath);
  if (basename(abs).toLowerCase() === LIBRARY_MANIFEST_FILENAME) {
    return { rootDir: dirname(abs), manifestPath: abs };
  }
  return { rootDir: abs, manifestPath: join(abs, LIBRARY_MANIFEST_FILENAME) };
}

function readContainedManifestRawSync(targetPath: string): {
  rootDir: string;
  realRoot: string;
  manifestPath: string;
  raw: Record<string, unknown>;
} {
  const absTarget = resolve(targetPath);
  const { rootDir, manifestPath } = resolveLibraryManifestLocation(absTarget);

  try {
    lstatSync(absTarget);
  } catch (error) {
    if (hasErrorCode(error, "ENOENT") || hasErrorCode(error, "ENOTDIR")) {
      throw fail("LIBRARY_NOT_FOUND", "/", `Library path does not exist: ${absTarget}`, absTarget);
    }
    throw fail(
      "LIBRARY_NOT_FOUND",
      "/",
      `Library path cannot be read: ${error instanceof Error ? error.message : String(error)}`,
      absTarget,
    );
  }

  let realRoot: string;
  try {
    const rootInfo = statSync(rootDir);
    if (!rootInfo.isDirectory()) {
      throw fail("LIBRARY_NOT_FOUND", "/", `Library root is not a directory: ${rootDir}`, rootDir);
    }
    realRoot = realpathSync(rootDir);
  } catch (error) {
    if (error instanceof DrawSourceError) {
      throw error;
    }
    throw fail(
      "LIBRARY_NOT_FOUND",
      "/",
      `Library root cannot be read: ${error instanceof Error ? error.message : String(error)}`,
      rootDir,
    );
  }

  let manifestText: string;
  try {
    const info = statSync(manifestPath);
    if (!info.isFile()) {
      throw fail("LIBRARY_NOT_FOUND", "/", "library.json is not a regular file.", manifestPath);
    }
    // Check canonical containment of library.json BEFORE reading its bytes so a
    // symlinked library.json pointing outside rootDir cannot leak external files.
    const realManifest = realpathSync(manifestPath);
    if (!isInsideCanonicalRoot(realRoot, realManifest)) {
      throw fail(
        "LIBRARY_PATH_ESCAPE",
        "/",
        "library.json resolves outside the library root directory.",
        manifestPath,
      );
    }
    manifestText = readFileSync(realManifest, "utf8");
  } catch (error) {
    if (error instanceof DrawSourceError) {
      throw error;
    }
    if (hasErrorCode(error, "ENOENT") || hasErrorCode(error, "ENOTDIR")) {
      throw fail(
        "LIBRARY_NOT_FOUND",
        "/",
        `No ${LIBRARY_MANIFEST_FILENAME} found in library directory ${rootDir}.`,
        manifestPath,
      );
    }
    throw fail(
      "LIBRARY_NOT_FOUND",
      "/",
      `library.json cannot be read: ${error instanceof Error ? error.message : String(error)}`,
      manifestPath,
    );
  }

  let raw: unknown;
  try {
    raw = JSON.parse(manifestText);
  } catch (error) {
    throw fail(
      "LIBRARY_JSON",
      "/",
      `library.json is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
      manifestPath,
    );
  }

  if (!isPlainObject(raw)) {
    throw fail("LIBRARY_INVALID", "/", "library.json must be a JSON object.", manifestPath);
  }

  return { rootDir, realRoot, manifestPath, raw };
}

/**
 * Lightweight manifest identity peek used during conventional discovery so
 * shadowed lower-priority libraries can be skipped before validating their
 * declared component/pack/theme targets.
 */
export function peekLibraryManifestIdentitySync(targetPath: string): {
  rootDir: string;
  realRoot: string;
  manifestPath: string;
  name?: string;
} {
  const { rootDir, realRoot, manifestPath, raw } = readContainedManifestRawSync(targetPath);
  const name = typeof raw.name === "string" && SLUG_PATTERN.test(raw.name) ? raw.name : undefined;
  return { rootDir, realRoot, manifestPath, ...(name ? { name } : {}) };
}

/**
 * Strictly load and validate a `library.json` (schemaVersion 1) manifest.
 * Static and read-only: never executes any library JavaScript.
 */
export function loadLibraryManifestSync(targetPath: string): ParsedLibraryManifest {
  const { rootDir, realRoot, manifestPath, raw } = readContainedManifestRawSync(targetPath);
  assertAllowedKeys(raw, MANIFEST_TOP_KEYS, [], manifestPath, "library.json");

  if (!Object.hasOwn(raw, "schemaVersion") || raw.schemaVersion !== 1) {
    throw fail(
      "LIBRARY_SCHEMA_VERSION",
      "/schemaVersion",
      `Unsupported or missing schemaVersion; expected 1 (got ${JSON.stringify(raw.schemaVersion)}).`,
      manifestPath,
    );
  }

  const name = raw.name;
  if (typeof name !== "string" || !SLUG_PATTERN.test(name)) {
    throw fail(
      "LIBRARY_INVALID",
      "/name",
      "Library name must be a lowercase slug matching /^[a-z0-9][a-z0-9_-]*$/.",
      manifestPath,
    );
  }

  let version: string | undefined;
  if (Object.hasOwn(raw, "version")) {
    version = readNonEmptyString(raw.version, "/version", manifestPath, "version");
  }

  let description: string | undefined;
  if (Object.hasOwn(raw, "description")) {
    description = readNonEmptyString(raw.description, "/description", manifestPath, "description", 240);
  }

  let guidance: string | undefined;
  let guidancePath: string | undefined;
  if (Object.hasOwn(raw, "guidance")) {
    const resolved = resolveInsideRoot(rootDir, realRoot, raw.guidance, "/guidance", manifestPath, "file", "guidance");
    if (!resolved.relativePath.toLowerCase().endsWith(".md")) {
      throw fail("LIBRARY_INVALID", "/guidance", "guidance must point to a .md file.", manifestPath);
    }
    guidance = resolved.relativePath;
    guidancePath = resolved.resolvedPath;
  }

  const packs: LibraryManifestPack[] = [];
  if (Object.hasOwn(raw, "packs")) {
    if (!Array.isArray(raw.packs)) {
      throw fail("LIBRARY_INVALID", "/packs", "packs must be an array of { name, path } objects.", manifestPath);
    }
    const seenPackNames = new Set<string>();
    for (let i = 0; i < raw.packs.length; i += 1) {
      const item = raw.packs[i];
      if (!isPlainObject(item)) {
        throw fail("LIBRARY_INVALID", pointer("packs", i), "Each pack entry must be an object.", manifestPath);
      }
      assertAllowedKeys(item, PACK_KEYS, ["packs", i], manifestPath, "pack entry");
      const packName = item.name;
      if (typeof packName !== "string" || !SLUG_PATTERN.test(packName)) {
        throw fail(
          "LIBRARY_INVALID",
          pointer("packs", i, "name"),
          "pack name must be a lowercase slug matching /^[a-z0-9][a-z0-9_-]*$/.",
          manifestPath,
        );
      }
      if (RESERVED_PACK_NAMES.has(packName)) {
        throw fail(
          "LIBRARY_INVALID",
          pointer("packs", i, "name"),
          `Pack name ${JSON.stringify(packName)} is reserved; choose a name other than core, trading, general, tech, or all.`,
          manifestPath,
        );
      }
      if (seenPackNames.has(packName)) {
        throw fail(
          "LIBRARY_INVALID",
          pointer("packs", i, "name"),
          `Duplicate pack name ${JSON.stringify(packName)} in library.json.`,
          manifestPath,
        );
      }
      seenPackNames.add(packName);

      const resolved = resolveInsideRoot(
        rootDir,
        realRoot,
        item.path,
        pointer("packs", i, "path"),
        manifestPath,
        "dir",
        "pack path",
      );
      packs.push({ name: packName, path: resolved.relativePath, dir: resolved.resolvedPath });
    }
  }

  const themes: LibraryManifestTheme[] = [];
  if (Object.hasOwn(raw, "themes")) {
    if (!Array.isArray(raw.themes)) {
      throw fail("LIBRARY_INVALID", "/themes", "themes must be an array.", manifestPath);
    }
    const seenThemeNames = new Set<string>();
    for (let i = 0; i < raw.themes.length; i += 1) {
      const item = raw.themes[i];
      if (!isPlainObject(item)) {
        throw fail("LIBRARY_INVALID", pointer("themes", i), "Each theme entry must be an object.", manifestPath);
      }
      assertAllowedKeys(item, THEME_KEYS, ["themes", i], manifestPath, "theme entry");
      const themeName = readNonEmptyString(item.name, pointer("themes", i, "name"), manifestPath, "theme name");
      if (seenThemeNames.has(themeName)) {
        throw fail(
          "LIBRARY_INVALID",
          pointer("themes", i, "name"),
          `Duplicate theme name ${JSON.stringify(themeName)} in library.json.`,
          manifestPath,
        );
      }
      seenThemeNames.add(themeName);

      const resolved = resolveInsideRoot(
        rootDir,
        realRoot,
        item.module,
        pointer("themes", i, "module"),
        manifestPath,
        "file",
        "theme module",
      );
      const exportName = Object.hasOwn(item, "export")
        ? readNonEmptyString(item.export, pointer("themes", i, "export"), manifestPath, "theme export")
        : themeName;
      const summary = Object.hasOwn(item, "summary")
        ? readNonEmptyString(item.summary, pointer("themes", i, "summary"), manifestPath, "theme summary")
        : undefined;

      themes.push({
        name: themeName,
        module: resolved.relativePath,
        modulePath: resolved.resolvedPath,
        export: exportName,
        ...(summary !== undefined ? { summary } : {}),
      });
    }
  }

  const components: LibraryManifestComponent[] = [];
  if (Object.hasOwn(raw, "components")) {
    if (!Array.isArray(raw.components)) {
      throw fail("LIBRARY_INVALID", "/components", "components must be an array.", manifestPath);
    }
    const seenComponentNames = new Set<string>();
    for (let i = 0; i < raw.components.length; i += 1) {
      const item = raw.components[i];
      if (!isPlainObject(item)) {
        throw fail("LIBRARY_INVALID", pointer("components", i), "Each component entry must be an object.", manifestPath);
      }
      assertAllowedKeys(item, COMPONENT_KEYS, ["components", i], manifestPath, "component entry");
      const compName = readNonEmptyString(item.name, pointer("components", i, "name"), manifestPath, "component name");
      if (seenComponentNames.has(compName)) {
        throw fail(
          "LIBRARY_INVALID",
          pointer("components", i, "name"),
          `Duplicate component name ${JSON.stringify(compName)} in library.json.`,
          manifestPath,
        );
      }
      seenComponentNames.add(compName);

      const kind = item.kind;
      if (typeof kind !== "string" || !LIBRARY_COMPONENT_KINDS.includes(kind as LibraryComponentKind)) {
        throw fail(
          "LIBRARY_INVALID",
          pointer("components", i, "kind"),
          `component kind must be one of ${LIBRARY_COMPONENT_KINDS.join(", ")}.`,
          manifestPath,
        );
      }

      const resolved = resolveInsideRoot(
        rootDir,
        realRoot,
        item.module,
        pointer("components", i, "module"),
        manifestPath,
        "file",
        "component module",
      );

      const exportName = Object.hasOwn(item, "export")
        ? readNonEmptyString(item.export, pointer("components", i, "export"), manifestPath, "component export")
        : compName;

      let style: LibraryComponentStyle = "function";
      if (Object.hasOwn(item, "style")) {
        if (typeof item.style !== "string" || !LIBRARY_COMPONENT_STYLES.includes(item.style as LibraryComponentStyle)) {
          throw fail(
            "LIBRARY_INVALID",
            pointer("components", i, "style"),
            `component style must be one of ${LIBRARY_COMPONENT_STYLES.join(", ")}.`,
            manifestPath,
          );
        }
        style = item.style as LibraryComponentStyle;
      }

      const summary = readNonEmptyString(
        item.summary,
        pointer("components", i, "summary"),
        manifestPath,
        "component summary",
      );

      const props = Object.hasOwn(item, "props")
        ? parseProps(item.props, ["components", i, "props"], manifestPath)
        : undefined;

      const returns = Object.hasOwn(item, "returns")
        ? readNonEmptyString(item.returns, pointer("components", i, "returns"), manifestPath, "component returns")
        : undefined;

      components.push({
        name: compName,
        kind: kind as LibraryComponentKind,
        module: resolved.relativePath,
        modulePath: resolved.resolvedPath,
        export: exportName,
        style,
        summary,
        ...(props !== undefined ? { props } : {}),
        ...(returns !== undefined ? { returns } : {}),
      });
    }
  }

  const examples: LibraryManifestExample[] = [];
  if (Object.hasOwn(raw, "examples")) {
    if (!Array.isArray(raw.examples)) {
      throw fail("LIBRARY_INVALID", "/examples", "examples must be an array.", manifestPath);
    }
    const seenExampleNames = new Set<string>();
    for (let i = 0; i < raw.examples.length; i += 1) {
      const item = raw.examples[i];
      if (!isPlainObject(item)) {
        throw fail("LIBRARY_INVALID", pointer("examples", i), "Each example entry must be an object.", manifestPath);
      }
      assertAllowedKeys(item, EXAMPLE_KEYS, ["examples", i], manifestPath, "example entry");
      const exampleName = readNonEmptyString(item.name, pointer("examples", i, "name"), manifestPath, "example name");
      if (seenExampleNames.has(exampleName)) {
        throw fail(
          "LIBRARY_INVALID",
          pointer("examples", i, "name"),
          `Duplicate example name ${JSON.stringify(exampleName)} in library.json.`,
          manifestPath,
        );
      }
      seenExampleNames.add(exampleName);

      const resolved = resolveInsideRoot(
        rootDir,
        realRoot,
        item.path,
        pointer("examples", i, "path"),
        manifestPath,
        "file",
        "example path",
      );
      const summary = Object.hasOwn(item, "summary")
        ? readNonEmptyString(item.summary, pointer("examples", i, "summary"), manifestPath, "example summary")
        : undefined;

      examples.push({
        name: exampleName,
        path: resolved.resolvedPath,
        relativePath: resolved.relativePath,
        ...(summary !== undefined ? { summary } : {}),
      });
    }
  }

  return {
    schemaVersion: 1,
    name,
    ...(version !== undefined ? { version } : {}),
    ...(description !== undefined ? { description } : {}),
    rootDir,
    manifestPath,
    ...(guidance !== undefined ? { guidance } : {}),
    ...(guidancePath !== undefined ? { guidancePath } : {}),
    packs,
    themes,
    components,
    examples,
  };
}

export async function loadLibraryManifest(targetPath: string): Promise<ParsedLibraryManifest> {
  return loadLibraryManifestSync(targetPath);
}

/** Check if a conventional library manifest exists as a regular file at `dir/library.json`. */
export function hasConventionalLibrarySync(dir: string): boolean {
  try {
    return statSync(join(dir, LIBRARY_MANIFEST_FILENAME)).isFile();
  } catch {
    return false;
  }
}

export const LIBRARY_HELP = [
  "list [--project directory] [--json]",
  "  locus-draw library show <name> [--project directory] [--json]",
  "",
  "Read-only discovery for configured and conventional Locus Draw Libraries.",
  "Parses library.json manifests statically without executing library JavaScript.",
].join("\n");

function parseLibraryCliArgs(rest: string[]): {
  subcommand?: "list" | "show";
  name?: string;
  project?: string;
  json: boolean;
  help: boolean;
} {
  if (rest.length === 0 || rest[0] === "--help" || rest[0] === "-h" || rest[0] === "help") {
    return { json: false, help: true };
  }
  const sub = rest[0];
  if (sub !== "list" && sub !== "show") {
    throw fail("CLI_ARGUMENT", "/", `Unknown library subcommand ${JSON.stringify(sub)}; use list or show.`);
  }
  let json = false;
  let project: string | undefined;
  let name: string | undefined;
  let help = false;

  for (let i = 1; i < rest.length; i += 1) {
    const token = rest[i];
    if (token === "--help" || token === "-h") {
      help = true;
      continue;
    }
    if (token === "--json") {
      if (json) {
        throw fail("CLI_ARGUMENT", "/", "Duplicate option --json.");
      }
      json = true;
      continue;
    }
    if (token === "--project") {
      const value = rest[i + 1];
      if (!value || value.startsWith("--") || project !== undefined) {
        throw fail("CLI_ARGUMENT", "/", "Duplicate or incomplete option --project.");
      }
      project = value;
      i += 1;
      continue;
    }
    if (token.startsWith("--")) {
      throw fail("CLI_ARGUMENT", "/", `Unknown option ${token}.`);
    }
    if (sub === "show" && name === undefined) {
      name = token;
      continue;
    }
    throw fail("CLI_ARGUMENT", "/", `Unexpected argument ${JSON.stringify(token)}.`);
  }

  if (sub === "show" && !help && !name) {
    throw fail("CLI_ARGUMENT", "/name", "locus-draw library show requires a library <name>.");
  }

  return { subcommand: sub, name, project, json, help };
}

function formatLibraryListText(items: readonly LibraryListItem[]): string {
  if (items.length === 0) {
    return "No libraries configured.\n";
  }
  const lines: string[] = [];
  for (const item of items) {
    const origin = item.discovery === "convention" ? `${item.source}/convention` : item.source;
    const summary = item.description ?? item.rootDir ?? item.file ?? "";
    const meta =
      item.format === "manifest-v1"
        ? ` (${item.componentCount ?? 0} components, ${item.themeCount ?? 0} themes, ${(item.packNames ?? []).length} packs)`
        : "";
    lines.push(`${item.name}\t${item.format}\t${origin}\t${summary}${meta}`);
  }
  return `${lines.join("\n")}\n`;
}

function formatLibraryDetailText(detail: LibraryDetail): string {
  const lines: string[] = [];
  lines.push(`${detail.name} (${detail.format}, ${detail.source}${detail.discovery === "convention" ? "/convention" : ""})`);
  if (detail.manifestName && detail.manifestName !== detail.name) {
    lines.push(`Manifest name: ${detail.manifestName}`);
  }
  if (detail.version) {
    lines.push(`Version: ${detail.version}`);
  }
  if (detail.description) {
    lines.push(`Description: ${detail.description}`);
  }
  if (detail.rootDir) {
    lines.push(`Root: ${detail.rootDir}`);
  }
  if (detail.manifestPath) {
    lines.push(`Manifest: ${detail.manifestPath}`);
  }
  if (detail.file && detail.format === "legacy-file") {
    lines.push(`File: ${detail.file}`);
  }
  if (detail.guidancePath) {
    lines.push(`Guidance: ${detail.guidancePath}`);
  }
  if (detail.packs.length > 0) {
    lines.push("\nPacks:");
    for (const pack of detail.packs) {
      lines.push(`  - ${pack.name}: ${pack.dir}`);
    }
  }
  if (detail.themes.length > 0) {
    lines.push("\nThemes:");
    for (const theme of detail.themes) {
      lines.push(`  - ${theme.name} (${theme.export}) -> ${theme.modulePath}${theme.summary ? ` — ${theme.summary}` : ""}`);
    }
  }
  if (detail.components.length > 0) {
    lines.push("\nComponents:");
    for (const comp of detail.components) {
      lines.push(`  - ${comp.name} [${comp.kind}, ${comp.style}] (${comp.export}) -> ${comp.modulePath}`);
      lines.push(`    ${comp.summary}`);
    }
  }
  if (detail.examples.length > 0) {
    lines.push("\nExamples:");
    for (const ex of detail.examples) {
      lines.push(`  - ${ex.name}: ${ex.path}${ex.summary ? ` — ${ex.summary}` : ""}`);
    }
  }
  return `${lines.join("\n")}\n`;
}

/**
 * CLI handler for `locus-draw library list|show`.
 * Imports `resolveSettings` lazily to avoid circular module initialization.
 */
export async function libraryMain(
  args: string[],
  context: { start?: string; home?: string } = {},
): Promise<number> {
  const parsed = parseLibraryCliArgs(args.slice(1));
  if (parsed.help || !parsed.subcommand) {
    process.stdout.write(`locus-draw library ${LIBRARY_HELP}\n`);
    return 0;
  }

  const { resolveLibraries } = await import("./settings.js");
  const resolved = await resolveLibraries({
    start: context.start,
    project: parsed.project,
    home: context.home,
  });

  if (parsed.subcommand === "list") {
    const items: LibraryListItem[] = resolved.map((entry) => ({
      name: entry.name,
      ...(entry.manifestName && entry.manifestName !== entry.name ? { manifestName: entry.manifestName } : {}),
      format: entry.format,
      source: entry.source,
      discovery: entry.discovery,
      ...(entry.profilePath ? { profilePath: entry.profilePath } : {}),
      ...(entry.format === "legacy-file" && entry.file ? { file: entry.file } : {}),
      ...(entry.rootDir ? { rootDir: entry.rootDir } : {}),
      ...(entry.manifestPath ? { manifestPath: entry.manifestPath } : {}),
      ...(entry.guidancePath ? { guidancePath: entry.guidancePath } : {}),
      ...(entry.version ? { version: entry.version } : {}),
      ...(entry.description ? { description: entry.description } : {}),
      ...(entry.format === "manifest-v1"
        ? {
            packNames: entry.packs.map((p) => p.name),
            componentCount: entry.components.length,
            themeCount: entry.themes.length,
          }
        : {}),
    }));
    if (parsed.json) {
      process.stdout.write(`${JSON.stringify({ libraries: items }, null, 2)}\n`);
    } else {
      process.stdout.write(formatLibraryListText(items));
    }
    return 0;
  }

  const target = resolved.find((entry) => entry.name === parsed.name);
  if (!target) {
    const available = resolved.map((entry) => entry.name);
    const hint = available.length > 0 ? ` Available: ${available.join(", ")}.` : " No libraries configured.";
    throw fail("LIBRARY_NOT_FOUND", "/name", `Unknown library ${JSON.stringify(parsed.name)}.${hint}`);
  }

  if (parsed.json) {
    process.stdout.write(`${JSON.stringify(target, null, 2)}\n`);
  } else {
    process.stdout.write(formatLibraryDetailText(target));
  }
  return 0;
}
