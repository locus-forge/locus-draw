import { lstatSync, readFileSync, statSync } from "node:fs";
import { lstat, readFile, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { DrawSourceError } from "../source/index.js";
import { includeNameProblem } from "../plantuml-transfer/includes.js";
import { hasErrorCode } from "./errors.js";

/**
 * Draw preferences: how an agent draws (`text`: a PlantUML source, `js`: a
 * JavaScript scene) and which style it uses, plus optional custom `assetPacks`
 * and `libraries`. Values come from the project profile, then the user profile,
 * then these defaults; no profile file is created by Draw.
 */
export const DEFAULT_SETTINGS = Object.freeze({ method: "text", style: "plantuml" });
export const METHODS = Object.freeze(["text", "js"] as const);
export const NAMED_STYLES = Object.freeze(["plantuml", "draw", "handwritten"]);
/** The project profile path relative to the nearest Git root or `--project`. */
export const PROJECT_PROFILE = ".locus/locus.draw.json";
const LEGACY_PROJECT_PROFILE = ".locus-draw.json";
/** The user profile, relative to the home directory. */
export const USER_PROFILE = join(".locus-draw", "settings.json");

const PROFILE_KEYS = new Set(["method", "style", "assetPacks", "libraries"]);
const ASSET_PACK_KEYS = new Set(["name", "path"]);
const LIBRARY_KEYS = new Set(["name", "path", "description"]);
const RESERVED_PACK_NAMES = new Set(["core", "trading", "general", "tech", "all"]);
const PACK_NAME_PATTERN = /^[a-z0-9][a-z0-9_-]*$/;

export const SETTINGS_HELP = [
  "[--project directory]",
  `  Prints the effective preferences as JSON: method (${METHODS.join(" or ")}) and style (${NAMED_STYLES.join(", ")} or a .iuml path),`,
  "  the source of each (project, user or defaults), the profile that set it, and any configured assetPacks or libraries. Defaults: method text, style plantuml.",
  `  Project: <project root>/${PROJECT_PROFILE}, or ${LEGACY_PROJECT_PROFILE} when it is absent.`,
  "  User: ~/.locus-draw/settings.json. The project root is the nearest directory with .git above",
  "  the current directory, or --project. Nothing is written.",
].join("\n");

const fail = (code: string, path: string, message: string, sourcePath?: string) =>
  new DrawSourceError([{ code, path, message, severity: "error", ...(sourcePath ? { sourcePath } : {}) }]);
const escapePointerToken = (token: string) => token.replaceAll("~", "~0").replaceAll("/", "~1");
/** A JSON Pointer to one top-level key (RFC 6901: `~` is written `~0`, `/` is written `~1`). */
const pointer = (...tokens: Array<string | number>) => `/${tokens.map((t) => escapePointerToken(String(t))).join("/")}`;

/** The nearest directory from `start` upwards that contains `.git` (a directory, or a file in a worktree). */
export async function findProjectRoot(start: string) {
  for (let directory = resolve(start); ; directory = dirname(directory)) {
    if (await lstat(join(directory, ".git")).then(() => true, () => false)) return directory;
    if (dirname(directory) === directory) return undefined;
  }
}

/** Synchronous counterpart of {@link findProjectRoot}. */
export function findProjectRootSync(start: string): string | undefined {
  for (let directory = resolve(start); ; directory = dirname(directory)) {
    try {
      lstatSync(join(directory, ".git"));
      return directory;
    } catch {
      if (dirname(directory) === directory) return undefined;
    }
  }
}

type DrawMethod = (typeof METHODS)[number];

export interface AssetPackProfileEntry {
  name: string;
  path: string;
}

export interface LibraryProfileEntry {
  name: string;
  path: string;
  description?: string;
}

export interface DrawProfile {
  method?: DrawMethod;
  style?: string;
  assetPacks?: AssetPackProfileEntry[];
  libraries?: LibraryProfileEntry[];
}

export interface ResolvedAssetPack {
  name: string;
  path: string;
  dir: string;
  source: "project" | "user";
  profilePath: string;
}

export interface ResolvedLibrary {
  name: string;
  path: string;
  file: string;
  description?: string;
  source: "project" | "user";
  profilePath: string;
}

function parseAssetPacks(raw: unknown, sourcePath: string): AssetPackProfileEntry[] {
  if (!Array.isArray(raw)) {
    throw fail("SETTINGS_INVALID", "/assetPacks", "assetPacks must be an array of { name, path } objects.", sourcePath);
  }
  const seenNames = new Set<string>();
  const entries: AssetPackProfileEntry[] = [];
  for (let index = 0; index < raw.length; index += 1) {
    const item = raw[index];
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      throw fail("SETTINGS_INVALID", pointer("assetPacks", index), "Each assetPack entry must be an object with name and path.", sourcePath);
    }
    for (const key of Object.keys(item)) {
      if (!ASSET_PACK_KEYS.has(key)) {
        throw fail("SETTINGS_INVALID", pointer("assetPacks", index, key), `Unknown key ${JSON.stringify(key)} in assetPack entry; allowed keys are name and path.`, sourcePath);
      }
    }
    const record = item as Record<string, unknown>;
    const name = record.name;
    if (typeof name !== "string" || !PACK_NAME_PATTERN.test(name)) {
      throw fail("SETTINGS_INVALID", pointer("assetPacks", index, "name"), "assetPack name must be a non-empty lowercase slug matching /^[a-z0-9][a-z0-9_-]*$/.", sourcePath);
    }
    if (RESERVED_PACK_NAMES.has(name)) {
      throw fail("SETTINGS_INVALID", pointer("assetPacks", index, "name"), `Pack name ${JSON.stringify(name)} is reserved; choose a name other than core, trading, general, tech, or all.`, sourcePath);
    }
    if (seenNames.has(name)) {
      throw fail("SETTINGS_INVALID", pointer("assetPacks", index, "name"), `Duplicate assetPack name ${JSON.stringify(name)} in profile.`, sourcePath);
    }
    seenNames.add(name);

    const packPath = record.path;
    if (typeof packPath !== "string" || packPath.trim().length === 0 || packPath.includes("\0")) {
      throw fail("SETTINGS_INVALID", pointer("assetPacks", index, "path"), "assetPack path must be a non-empty string.", sourcePath);
    }
    entries.push({ name, path: packPath });
  }
  return entries;
}

function parseLibraries(raw: unknown, sourcePath: string): LibraryProfileEntry[] {
  if (!Array.isArray(raw)) {
    throw fail("SETTINGS_INVALID", "/libraries", "libraries must be an array of { name, path, description? } objects.", sourcePath);
  }
  const seenNames = new Set<string>();
  const entries: LibraryProfileEntry[] = [];
  for (let index = 0; index < raw.length; index += 1) {
    const item = raw[index];
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      throw fail("SETTINGS_INVALID", pointer("libraries", index), "Each library entry must be an object with name and path.", sourcePath);
    }
    for (const key of Object.keys(item)) {
      if (!LIBRARY_KEYS.has(key)) {
        throw fail("SETTINGS_INVALID", pointer("libraries", index, key), `Unknown key ${JSON.stringify(key)} in library entry; allowed keys are name, path, and description.`, sourcePath);
      }
    }
    const record = item as Record<string, unknown>;
    const name = record.name;
    if (typeof name !== "string" || name.trim().length === 0) {
      throw fail("SETTINGS_INVALID", pointer("libraries", index, "name"), "library name must be a non-empty string.", sourcePath);
    }
    if (seenNames.has(name)) {
      throw fail("SETTINGS_INVALID", pointer("libraries", index, "name"), `Duplicate library name ${JSON.stringify(name)} in profile.`, sourcePath);
    }
    seenNames.add(name);

    const libPath = record.path;
    if (typeof libPath !== "string" || libPath.trim().length === 0 || libPath.includes("\0")) {
      throw fail("SETTINGS_INVALID", pointer("libraries", index, "path"), "library path must be a non-empty string.", sourcePath);
    }

    let description: string | undefined;
    if (Object.hasOwn(record, "description")) {
      if (typeof record.description !== "string" || record.description.trim().length === 0) {
        throw fail("SETTINGS_INVALID", pointer("libraries", index, "description"), "library description must be a non-empty string when provided.", sourcePath);
      }
      description = record.description;
    }

    entries.push({
      name,
      path: libPath,
      ...(description !== undefined ? { description } : {}),
    });
  }
  return entries;
}

function parseProfileContent(text: string, path: string): DrawProfile {
  let profile: unknown;
  try {
    profile = JSON.parse(text);
  } catch (error) {
    throw fail("SETTINGS_JSON", "/", `The profile is not valid JSON: ${error instanceof Error ? error.message : String(error)}`, path);
  }
  if (typeof profile !== "object" || profile === null || Array.isArray(profile))
    throw fail("SETTINGS_INVALID", "/", "The profile must be a JSON object.", path);
  for (const key of Object.keys(profile))
    if (!PROFILE_KEYS.has(key))
      throw fail("SETTINGS_INVALID", pointer(key), `Unknown key ${JSON.stringify(key)}; a profile supports only method, style, assetPacks, and libraries.`, path);
  const method = Object.hasOwn(profile, "method") && "method" in profile ? profile.method : undefined;
  const style = Object.hasOwn(profile, "style") && "style" in profile ? profile.style : undefined;
  if (Object.hasOwn(profile, "method") && method !== "text" && method !== "js")
    throw fail("SETTINGS_INVALID", "/method", `method must be ${METHODS.join(" or ")}.`, path);
  if (Object.hasOwn(profile, "style")) {
    const named = NAMED_STYLES.some((name) => name === style);
    const file = typeof style === "string" && style.endsWith(".iuml") && style.length > 5 && !style.includes("\0") && !isAbsolute(style);
    if (typeof style !== "string" || (!named && !file))
      throw fail("SETTINGS_INVALID", "/style", `style must be ${NAMED_STYLES.join(" or ")}, or a .iuml path relative to the profile.`, path);
    const problem = named ? undefined : includeNameProblem(basename(style));
    if (problem)
      throw fail("SETTINGS_INVALID", "/style", `The style file name ${JSON.stringify(basename(style))} cannot be included by name: ${problem}.`, path);
  }
  const assetPacks = Object.hasOwn(profile, "assetPacks") && "assetPacks" in profile
    ? parseAssetPacks(profile.assetPacks, path)
    : undefined;
  const libraries = Object.hasOwn(profile, "libraries") && "libraries" in profile
    ? parseLibraries(profile.libraries, path)
    : undefined;
  return {
    ...(method === "text" || method === "js" ? { method } : {}),
    ...(typeof style === "string" ? { style } : {}),
    ...(assetPacks !== undefined ? { assetPacks } : {}),
    ...(libraries !== undefined ? { libraries } : {}),
  };
}

/**
 * Read and validate one profile. Returns undefined when nothing exists at
 * the path; a link to a missing file is unreadable, not absent. A profile is a
 * JSON object with optional keys `method`, `style`, `assetPacks`, and
 * `libraries`; anything else is refused with the file's path:
 * `SETTINGS_UNREADABLE` (not a readable regular file), `SETTINGS_JSON` (not
 * JSON) or `SETTINGS_INVALID` (an unknown key or a wrong value, at its JSON
 * pointer). A style path must be relative to the profile and end in `.iuml`,
 * and its file name must work as a literal `!include` line (see
 * `includeNameProblem`), because `style add` prints that line.
 */
export async function readProfile(path: string, { allowNonDirectoryParent = false } = {}): Promise<DrawProfile | undefined> {
  let text: string;
  try {
    await lstat(path);
  } catch (error) {
    if (hasErrorCode(error, "ENOENT") || (allowNonDirectoryParent && hasErrorCode(error, "ENOTDIR")))
      return undefined;
    throw fail("SETTINGS_UNREADABLE", "/", `The profile cannot be read: ${error instanceof Error ? error.message : String(error)}`, path);
  }
  try {
    if (!(await stat(path)).isFile()) throw fail("SETTINGS_UNREADABLE", "/", "The profile is not a regular file.", path);
    text = await readFile(path, "utf8");
  } catch (error) {
    if (error instanceof DrawSourceError) throw error;
    throw fail("SETTINGS_UNREADABLE", "/", `The profile cannot be read: ${error instanceof Error ? error.message : String(error)}`, path);
  }
  return parseProfileContent(text, path);
}

/** Synchronous counterpart of {@link readProfile}. */
export function readProfileSync(path: string, { allowNonDirectoryParent = false } = {}): DrawProfile | undefined {
  let text: string;
  try {
    lstatSync(path);
  } catch (error) {
    if (hasErrorCode(error, "ENOENT") || (allowNonDirectoryParent && hasErrorCode(error, "ENOTDIR")))
      return undefined;
    throw fail("SETTINGS_UNREADABLE", "/", `The profile cannot be read: ${error instanceof Error ? error.message : String(error)}`, path);
  }
  try {
    if (!statSync(path).isFile()) throw fail("SETTINGS_UNREADABLE", "/", "The profile is not a regular file.", path);
    text = readFileSync(path, "utf8");
  } catch (error) {
    if (error instanceof DrawSourceError) throw error;
    throw fail("SETTINGS_UNREADABLE", "/", `The profile cannot be read: ${error instanceof Error ? error.message : String(error)}`, path);
  }
  return parseProfileContent(text, path);
}

async function readProjectProfile(root: string) {
  const path = join(root, PROJECT_PROFILE);
  const legacyPath = join(root, LEGACY_PROJECT_PROFILE);
  // A pre-existing file at .locus leaves only the old project path available.
  const profile = await readProfile(path, { allowNonDirectoryParent: true });
  if (profile !== undefined) {
    const legacyExists = await lstat(legacyPath).then(() => true, () => false);
    return { path, profile, ...(legacyExists ? { ignoredLegacyPath: legacyPath } : {}) };
  }

  const legacy = await readProfile(legacyPath);
  return legacy === undefined ? { path, profile } : { path: legacyPath, profile: legacy };
}

function readProjectProfileSync(root: string) {
  const path = join(root, PROJECT_PROFILE);
  const legacyPath = join(root, LEGACY_PROJECT_PROFILE);
  const profile = readProfileSync(path, { allowNonDirectoryParent: true });
  if (profile !== undefined) {
    let legacyExists = false;
    try {
      lstatSync(legacyPath);
      legacyExists = true;
    } catch {
      legacyExists = false;
    }
    return { path, profile, ...(legacyExists ? { ignoredLegacyPath: legacyPath } : {}) };
  }

  const legacy = readProfileSync(legacyPath);
  return legacy === undefined ? { path, profile } : { path: legacyPath, profile: legacy };
}

interface ProfileLevel {
  source: "project" | "user";
  path: string;
  profile: DrawProfile | undefined;
  ignoredLegacyPath?: string;
}

function resolveProfilePath(rawPath: string, profilePath: string, home: string): string {
  if (rawPath === "~") {
    return resolve(home);
  }
  if (rawPath.startsWith("~/") || rawPath.startsWith("~\\")) {
    return resolve(home, rawPath.slice(2));
  }
  return resolve(dirname(profilePath), rawPath);
}

function mergeResolvedLevels(projectLevel: ProfileLevel | null, userLevel: ProfileLevel, home: string) {
  const levels = projectLevel ? [projectLevel, userLevel] : [userLevel];
  const setting = <Key extends "method" | "style">(key: Key) => {
    for (const level of levels) {
      const value = level.profile?.[key];
      if (value === undefined) continue;
      const file = key === "style" && !NAMED_STYLES.some((name) => name === value)
        ? resolve(dirname(level.path), value) : undefined;
      return { value, source: level.source, path: level.path, ...(file ? { file } : {}) };
    }
    return { value: DEFAULT_SETTINGS[key], source: "defaults" as const };
  };

  // Project entries override user entries with the same name.
  const assetPacks: ResolvedAssetPack[] = [];
  const seenPackNames = new Set<string>();
  for (const level of levels) {
    for (const entry of level.profile?.assetPacks ?? []) {
      if (seenPackNames.has(entry.name)) continue;
      seenPackNames.add(entry.name);
      assetPacks.push({
        name: entry.name,
        path: entry.path,
        dir: resolveProfilePath(entry.path, level.path, home),
        source: level.source,
        profilePath: level.path,
      });
    }
  }

  const libraries: ResolvedLibrary[] = [];
  const seenLibraryNames = new Set<string>();
  for (const level of levels) {
    for (const entry of level.profile?.libraries ?? []) {
      if (seenLibraryNames.has(entry.name)) continue;
      seenLibraryNames.add(entry.name);
      libraries.push({
        name: entry.name,
        path: entry.path,
        file: resolveProfilePath(entry.path, level.path, home),
        ...(entry.description !== undefined ? { description: entry.description } : {}),
        source: level.source,
        profilePath: level.path,
      });
    }
  }

  const describe = ({ path, profile, ignoredLegacyPath }: ProfileLevel) => ({
    path,
    found: profile !== undefined,
    ...(ignoredLegacyPath ? { ignoredLegacyPath } : {}),
  });

  return {
    method: setting("method"),
    style: setting("style"),
    ...(assetPacks.length > 0 ? { assetPacks } : {}),
    ...(libraries.length > 0 ? { libraries } : {}),
    profiles: { project: projectLevel ? describe(projectLevel) : null, user: describe(userLevel) },
  };
}

/**
 * The effective preferences for a directory. Each value is taken from the
 * project profile, else the user profile, else {@link DEFAULT_SETTINGS}, and
 * reports its `source` and the `path` of the profile that set it; a style
 * path also gives the absolute `file` it names. `assetPacks` and `libraries`
 * merge project entries over user entries by name and are omitted when empty.
 * `profiles` reports the active project and user paths, plus an ignored legacy
 * path when both project files exist. `project` is null outside a project.
 * Reads only.
 */
export async function resolveSettings({
  start = process.cwd(), project, home = homedir(),
}: { start?: string; project?: string; home?: string } = {}) {
  let root: string | undefined;
  if (project) {
    root = resolve(project);
    if (!(await stat(root).then((info) => info.isDirectory(), () => false)))
      throw fail("CLI_ARGUMENT", "/project", "--project must name an existing directory.");
  } else root = await findProjectRoot(start);
  const projectLevel: ProfileLevel | null = root ? { source: "project", ...await readProjectProfile(root) } : null;
  const userPath = join(resolve(home), USER_PROFILE);
  const userLevel: ProfileLevel = { source: "user", path: userPath, profile: await readProfile(userPath) };
  return mergeResolvedLevels(projectLevel, userLevel, home);
}

/** Synchronous counterpart of {@link resolveSettings}. */
export function resolveSettingsSync({
  start = process.cwd(), project, home = homedir(),
}: { start?: string; project?: string; home?: string } = {}) {
  let root: string | undefined;
  if (project) {
    root = resolve(project);
    let isDir = false;
    try {
      isDir = statSync(root).isDirectory();
    } catch {
      isDir = false;
    }
    if (!isDir) {
      throw fail("CLI_ARGUMENT", "/project", "--project must name an existing directory.");
    }
  } else {
    root = findProjectRootSync(start);
  }
  const projectLevel: ProfileLevel | null = root ? { source: "project", ...readProjectProfileSync(root) } : null;
  const userPath = join(resolve(home), USER_PROFILE);
  const userLevel: ProfileLevel = { source: "user", path: userPath, profile: readProfileSync(userPath) };
  return mergeResolvedLevels(projectLevel, userLevel, home);
}

export type ResolvedSettings = ReturnType<typeof resolveSettingsSync>;

/** Read `--key value` pairs; every key must be known and given once. */
export function readFlags<Key extends string>(rest: string[], known: readonly Key[]): Partial<Record<Key, string>> {
  const flags: Partial<Record<Key, string>> = {};
  for (let index = 0; index < rest.length; index += 2) {
    const key = known.find((option) => option === rest[index]);
    const value = rest[index + 1];
    if (!key || !value || value.startsWith("--") || key in flags)
      throw fail("CLI_ARGUMENT", "/", `Unknown, duplicate or incomplete option ${rest[index]}.`);
    flags[key] = value;
  }
  return flags;
}

/** `locus-draw settings [--project directory]`: print the effective preferences. */
export async function settingsMain(args: string[]) {
  const rest = args.slice(1);
  if (rest.includes("--help")) {
    process.stdout.write(`locus-draw settings ${SETTINGS_HELP}\n`);
    return 0;
  }
  const flags = readFlags(rest, ["--project"]);
  process.stdout.write(JSON.stringify(await resolveSettings({ project: flags["--project"] })) + "\n");
  return 0;
}

/** Explicit selection wins. PlantUML include styles retain their existing behavior. */
export async function resolveBuildStyle(requested?: string): Promise<"default" | "handwritten"> {
  if (requested !== undefined) {
    if (requested === 'default' || requested === 'handwritten') return requested;
    throw fail('CLI_ARGUMENT', '/style', 'Choose --style default or handwritten.');
  }
  return (await resolveSettings()).style.value === 'handwritten' ? 'handwritten' : 'default';
}
