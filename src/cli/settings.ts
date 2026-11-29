import { lstat, readFile, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { DrawSourceError } from "../source/index.js";
import { includeNameProblem } from "../plantuml-transfer/includes.js";
import { hasErrorCode } from "./errors.js";

/**
 * Draw preferences: how an agent draws (`text`: a PlantUML source, `js`: a
 * JavaScript scene) and which style it uses. Values come
 * from the project profile, then the user profile, then these defaults; no
 * profile file is created by Draw.
 */
export const DEFAULT_SETTINGS = Object.freeze({ method: "text", style: "plantuml" });
export const METHODS = Object.freeze(["text", "js"] as const);
export const NAMED_STYLES = Object.freeze(["plantuml", "draw", "handwritten"]);
/** The project profile path relative to the nearest Git root or `--project`. */
export const PROJECT_PROFILE = ".locus/locus.draw.json";
const LEGACY_PROJECT_PROFILE = ".locus-draw.json";
/** The user profile, relative to the home directory. */
export const USER_PROFILE = join(".locus-draw", "settings.json");
export const SETTINGS_HELP = [
  "[--project directory]",
  `  Prints the effective preferences as JSON: method (${METHODS.join(" or ")}) and style (${NAMED_STYLES.join(", ")} or a .iuml path),`,
  "  the source of each (project, user or defaults) and the profile that set it. Defaults: method text, style plantuml.",
  `  Project: <project root>/${PROJECT_PROFILE}, or ${LEGACY_PROJECT_PROFILE} when it is absent.`,
  "  User: ~/.locus-draw/settings.json. The project root is the nearest directory with .git above",
  "  the current directory, or --project. Nothing is written.",
].join("\n");

const fail = (code: string, path: string, message: string, sourcePath?: string) =>
  new DrawSourceError([{ code, path, message, severity: "error", ...(sourcePath ? { sourcePath } : {}) }]);
/** A JSON Pointer to one top-level key (RFC 6901: `~` is written `~0`, `/` is written `~1`). */
const pointer = (key: string) => `/${key.replaceAll("~", "~0").replaceAll("/", "~1")}`;

/** The nearest directory from `start` upwards that contains `.git` (a directory, or a file in a worktree). */
export async function findProjectRoot(start: string) {
  for (let directory = resolve(start); ; directory = dirname(directory)) {
    if (await lstat(join(directory, ".git")).then(() => true, () => false)) return directory;
    if (dirname(directory) === directory) return undefined;
  }
}

/**
 * Read and validate one profile. Returns undefined when nothing exists at
 * the path; a link to a missing file is unreadable, not absent. A profile is a JSON object with only the optional keys `method` and
 * `style`; anything else is refused with the file's path:
 * `SETTINGS_UNREADABLE` (not a readable regular file), `SETTINGS_JSON` (not
 * JSON) or `SETTINGS_INVALID` (an unknown key or a wrong value, at its JSON
 * pointer). A style path must be relative to the profile and end in `.iuml`,
 * and its file name must work as a literal `!include` line (see
 * `includeNameProblem`), because `style add` prints that line.
 */
type DrawMethod = (typeof METHODS)[number];
interface DrawProfile {
  method?: DrawMethod;
  style?: string;
}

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
  let profile: unknown;
  try {
    profile = JSON.parse(text);
  } catch (error) {
    throw fail("SETTINGS_JSON", "/", `The profile is not valid JSON: ${error instanceof Error ? error.message : String(error)}`, path);
  }
  if (typeof profile !== "object" || profile === null || Array.isArray(profile))
    throw fail("SETTINGS_INVALID", "/", "The profile must be a JSON object.", path);
  for (const key of Object.keys(profile))
    if (!Object.hasOwn(DEFAULT_SETTINGS, key))
      throw fail("SETTINGS_INVALID", pointer(key), `Unknown key ${JSON.stringify(key)}; a profile has only method and style.`, path);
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
  return {
    ...(method === "text" || method === "js" ? { method } : {}),
    ...(typeof style === "string" ? { style } : {}),
  };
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

/**
 * The effective preferences for a directory. Each value is taken from the
 * project profile, else the user profile, else {@link DEFAULT_SETTINGS}, and
 * reports its `source` and the `path` of the profile that set it; a style
 * path also gives the absolute `file` it names. `profiles` reports the active
 * project and user paths, plus an ignored legacy path when both project files
 * exist. `project` is null outside a project. Reads only.
 */
interface ProfileLevel {
  source: "project" | "user";
  path: string;
  profile: DrawProfile | undefined;
  ignoredLegacyPath?: string;
}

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
  const levels = projectLevel ? [projectLevel, userLevel] : [userLevel];
  const setting = <Key extends keyof DrawProfile>(key: Key) => {
    for (const level of levels) {
      const value = level.profile?.[key];
      if (value === undefined) continue;
      const file = key === "style" && !NAMED_STYLES.some((name) => name === value)
        ? resolve(dirname(level.path), value) : undefined;
      return { value, source: level.source, path: level.path, ...(file ? { file } : {}) };
    }
    return { value: DEFAULT_SETTINGS[key], source: "defaults" as const };
  };
  const describe = ({ path, profile, ignoredLegacyPath }: ProfileLevel) => ({
    path,
    found: profile !== undefined,
    ...(ignoredLegacyPath ? { ignoredLegacyPath } : {}),
  });
  return {
    method: setting("method"),
    style: setting("style"),
    profiles: { project: projectLevel ? describe(projectLevel) : null, user: describe(userLevel) },
  };
}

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
