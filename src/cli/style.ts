import { randomUUID } from "node:crypto";
import { link, lstat, readFile, realpath, rm, stat, writeFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { DrawSourceError } from "../source/index.js";
import { DRAW_RESOURCE_DIR } from "../plantuml-transfer/runner.js";
import { readFlags, resolveSettings } from "./settings.js";
import { hasErrorCode } from "./errors.js";

/** The Draw style file: plain PlantUML `<style>` (and C4 styles) shipped with the skill resources. */
export const DRAW_STYLE_FILE = "draw-style.iuml";
export const STYLE_HELP = [
  "add --dir source-directory [--project directory]",
  `  Copies the style file beside a PlantUML source, so PlantUML and locus-draw build read the same file: ${DRAW_STYLE_FILE},`,
  "  or the author's own .iuml when the effective settings name one (see locus-draw settings). Include it in the source",
  `  with the printed line, after any standard library include. An identical file already there is kept; a different one`,
  "  is refused with STYLE_EXISTS, and a --dir that is a symbolic link with STYLE_LINK. Prints the file and the include line as JSON.",
].join("\n");

const fail = (code: string, path: string, message: string, sourcePath?: string) =>
  new DrawSourceError([{ code, path, message, severity: "error", ...(sourcePath ? { sourcePath } : {}) }]);

/**
 * Copy the effective style file into `dir`: the author's `.iuml` that a
 * profile names, otherwise the Draw style file (also when the settings say
 * `plantuml`: running the command asks for a style).
 *
 * `dir` itself must not be a symbolic link (`STYLE_LINK`); the settings and
 * the copy use its real path, which is the `file` printed. Nothing is
 * replaced: an identical regular file is kept (`copied: false`); a different
 * file, or anything that is not a regular file, gives `STYLE_EXISTS`. The copy
 * is written whole under a temporary name in the same directory and then
 * linked to its name, which fails rather than replace a file: a failed write
 * leaves nothing under that name, and concurrent runs end with one copy. A
 * named `.iuml` that is missing gives `STYLE_MISSING`.
 */
export async function addStyle({ dir, project, home }: { dir: string; project?: string; home?: string }) {
  const given = resolve(dir);
  const entry = await lstat(given).catch(() => undefined);
  if (entry?.isSymbolicLink())
    throw fail("STYLE_LINK", "/dir", `${given} is a symbolic link; pass the directory it points to.`);
  if (!entry?.isDirectory()) throw fail("CLI_ARGUMENT", "/dir", "--dir must name an existing directory.");
  const directory = await realpath(given);
  const settings = await resolveSettings({ start: directory, project, ...(home ? { home } : {}) });
  if (settings.style.value === 'handwritten')
    throw fail("CLI_ARGUMENT", "/style", "Handwritten is applied by build; no PlantUML include is needed.");
  const own = "file" in settings.style ? settings.style.file : undefined;
  const from = own ?? join(DRAW_RESOURCE_DIR, DRAW_STYLE_FILE);
  let content;
  try {
    if (!(await stat(from)).isFile()) throw new Error("not a regular file");
    content = await readFile(from);
  } catch (error) {
    const reason = error instanceof Error ? ("code" in error ? error.code ?? error.message : error.message) : String(error);
    throw fail("STYLE_MISSING", "/style", `The style file ${from} cannot be read (${reason}).`, "path" in settings.style ? settings.style.path : undefined);
  }
  const name = own ? basename(own) : DRAW_STYLE_FILE;
  const target = join(directory, name);
  const differs = () => fail("STYLE_EXISTS", "/dir", `${target} already exists and is not an identical copy of ${from}; it was kept.`);
  /** True when an identical regular file is already there, false when nothing is; anything else is refused. */
  const kept = async () => {
    const existing = await lstat(target).catch((error: unknown) => {
      if (hasErrorCode(error, "ENOENT")) return undefined;
      throw error;
    });
    if (!existing) return false;
    if (!existing.isFile() || !(await readFile(target)).equals(content)) throw differs();
    return true;
  };
  let copied = false;
  if (!(await kept())) {
    // A short fixed name, so a target name at the file system's length limit still fits.
    const temporary = join(directory, `.draw-${randomUUID()}.tmp`);
    try {
      await writeFile(temporary, content, { flag: "wx" });
      await link(temporary, target).then(
        () => { copied = true; },
        async (error: unknown) => {
          if (!hasErrorCode(error, "EEXIST")) throw error;
          // Another run published first: its copy is kept only when it is identical.
          if (!(await kept())) throw differs();
        },
      );
    } finally {
      await rm(temporary, { force: true });
    }
  }
  return {
    file: target,
    include: `!include ${name}`,
    style: own ? settings.style.value : "draw",
    from,
    copied,
  };
}

/** `locus-draw style add --dir source-directory [--project directory]`. */
export async function styleMain(args: string[]) {
  const [, action, ...rest] = args;
  if (action === "--help" || rest.includes("--help")) {
    process.stdout.write(`locus-draw style ${STYLE_HELP}\n`);
    return 0;
  }
  if (action !== "add") throw fail("CLI_ARGUMENT", "/", "Use locus-draw style add --dir source-directory.");
  const flags = readFlags(rest, ["--dir", "--project"]);
  if (!flags["--dir"]) throw fail("CLI_ARGUMENT", "/dir", "--dir is required.");
  process.stdout.write(JSON.stringify(await addStyle({ dir: flags["--dir"], project: flags["--project"] })) + "\n");
  return 0;
}
