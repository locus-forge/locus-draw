import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, extname, join, resolve } from "node:path";
import {
  DrawSourceError, parseDiagramSourceText, parsePlantumlSource, printPlantumlPreview,
  type DiagramSource, type SourceDiagnostic, type SourceLocations,
} from "../source/index.js";
import { packageRoot } from "../package/paths.js";
import { hasErrorCode } from "./errors.js";

const SOURCE_OPTIONS = ["--source", "--out", "--out-dir", "--chromium", "--timeout", "--mode", "--plantuml", "--style"] as const;
type SourceFlags = Partial<Record<(typeof SOURCE_OPTIONS)[number], string>>;
interface ParsedSource {
  source: Readonly<DiagramSource>;
  diagnostics: SourceDiagnostic[];
  locations: SourceLocations;
}

const fail = (code: string, path: string, message: string) =>
  new DrawSourceError([{ code, path, message }]);

export const BUILD_MODES = Object.freeze(["transfer", "legacy"] as const);
/** The `build` usage that `locus-draw build --help` prints after the source. */
export const BUILD_HELP = [
  "--out-dir new-directory [--chromium executable] [--timeout milliseconds] [--plantuml executable] [--mode transfer|legacy] [--style default|handwritten] [--svg]",
  "  A .puml source is transferred by default: the installed PlantUML (--plantuml, LOCUS_DRAW_PLANTUML or plantuml on PATH)",
  "  draws it, and every page becomes <stem>.excalidraw, <stem>.png and <stem>.grid.json (then <stem>_001.*, ...) plus diagnostics.json.",
  "  --svg also exports <stem>.svg for each transferred page, from the same scene as its PNG.",
  "  <stem>.grid.json gives the page's grid (step, origin) and the cell of each named element's center.",
  "  Source lines `'draw: place <name> at (<x>, <y>)` move a named element's center to a cell (steps of 0.5) and",
  "  reroute its links; `'draw: grid step (<x>, <y>)` sets the step instead of measuring it from PlantUML's layout.",
  "  A block comment `/' LM_Details(<name>)` ... `'/` (CommonMark kept as written) and a line comment",
  "  `' LM_Sources(<name>, <source>, ...)` give a named element details and sources: a page with them also gets",
  "  <stem>.details.json, each entry bound to the scene element by its id and name.",
  "  --style handwritten applies Excalifont and keeps authored fills; default keeps the source appearance.",
  "  --mode legacy builds the previous Draw dialect (LM_* declarations, source.map.json, <id>.excalidraw, <id>.png);",
  "  a .map.json source always uses it. --timeout bounds the PlantUML run and each browser step.",
].join("\n");
type BuildMode = (typeof BUILD_MODES)[number];

/**
 * Choose how `build` reads its source. A `.puml` source is transferred from
 * PlantUML's own SVG unless `--mode legacy` asks for the previous Draw
 * dialect; a `.map.json` source always takes the previous path. `--mode` and
 * `--plantuml` belong to `build` only.
 * Returns undefined for compile or preview.
 */
export function buildMode(command: string | undefined, flags: SourceFlags & { "--source": string }): BuildMode | undefined {
  if (command !== "build") {
    if (flags["--mode"] || flags["--plantuml"])
      throw fail("CLI_ARGUMENT", "/mode", `${command} does not accept --mode or --plantuml.`);
    return undefined;
  }
  const requested = BUILD_MODES.find((mode) => mode === flags["--mode"]);
  if (flags["--mode"] && !requested)
    throw fail("CLI_ARGUMENT", "/mode", `--mode must be one of ${BUILD_MODES.join(", ")}.`);
  const plantuml = extname(flags["--source"]).toLowerCase() === ".puml";
  if (requested === "transfer" && !plantuml)
    throw fail("CLI_ARGUMENT", "/mode", "--mode transfer needs a .puml source.");
  const mode = requested ?? (plantuml ? "transfer" : "legacy");
  if (mode === "legacy" && flags["--plantuml"])
    throw fail("CLI_ARGUMENT", "/plantuml", "--plantuml applies only to the transfer mode.");
  return mode;
}

async function readSource(path: string): Promise<ParsedSource> {
  const sourcePath = resolve(path),
    info = await stat(sourcePath);
  if (!info.isFile() || info.size > 4 * 1024 * 1024)
    throw fail(
      "SOURCE_SIZE",
      "/source",
      "Source must be a regular file of at most 4 MiB.",
    );
  const text = await readFile(sourcePath, "utf8");
  if (extname(sourcePath).toLowerCase() === ".puml")
    return parsePlantumlSource(text, { sourcePath });
  if (extname(sourcePath).toLowerCase() === ".json")
    return {
      source: parseDiagramSourceText(text),
      diagnostics: [],
      locations: {},
    };
  throw fail("SOURCE_FORMAT", "/source", "Use a .puml or .map.json source.");
}

export async function sourceMain(args: string[]) {
  const [command, ...rest] = args;
  const flags: SourceFlags = {};
  let svg = false;
  if (rest.includes("--help")) {
    process.stdout.write(
      `locus-draw ${command} --source diagram.puml ${command === "compile" ? "--out source.map.json" : command === "preview" ? "--out-dir new-preview-directory" : BUILD_HELP}\n`,
    );
    return 0;
  }
  for (let index = 0; index < rest.length; index++) {
    if (rest[index] === "--svg") {
      if (svg) throw fail("CLI_ARGUMENT", "/svg", "Duplicate option --svg.");
      svg = true;
      continue;
    }
    const key = SOURCE_OPTIONS.find((option) => option === rest[index]);
    const value = rest[index + 1];
    if (
      !key ||
      !value ||
      value.startsWith("--") ||
      key in flags
    )
      throw fail(
        "CLI_ARGUMENT",
        "/",
        `Unknown, duplicate or incomplete option ${rest[index]}.`,
      );
    flags[key] = value;
    index++;
  }
  if (!flags["--source"])
    throw fail("CLI_ARGUMENT", "/source", "--source is required.");
  // A .puml build is transferred from PlantUML's SVG unless --mode legacy is given.
  if (command !== "build" && flags["--style"] !== undefined)
    throw fail("CLI_ARGUMENT", "/style", "--style belongs to build.");
  const mode = buildMode(command, { ...flags, "--source": flags["--source"] });
  if (svg && mode !== "transfer")
    throw fail("CLI_ARGUMENT", "/svg", "--svg applies only to a transfer build from PlantUML.");
  const style = command === "build" ? await (await import("./settings.js")).resolveBuildStyle(flags["--style"]) : undefined;
  if (mode === "transfer") {
    const { transferBuild } = await import("../standalone/node/transfer.js");
    return transferBuild(flags["--source"], {
      outDir: flags["--out-dir"],
      out: flags["--out"],
      chromiumPath: flags["--chromium"] ?? (process.env.CHROMIUM_PATH || undefined),
      timeoutMs: flags["--timeout"] ? Number(flags["--timeout"]) : 60000,
      style,
      plantumlPath: flags["--plantuml"],
      svg,
    });
  }
  const parsed = await readSource(flags["--source"]);
  if (command === "compile") {
    if (
      !flags["--out"] ||
      flags["--out-dir"] ||
      flags["--chromium"] ||
      flags["--timeout"]
    )
      throw fail(
        "CLI_ARGUMENT",
        "/out",
        "compile requires only --source and --out.",
      );
    await writeFile(
      resolve(flags["--out"]),
      JSON.stringify(parsed.source, null, 2) + "\n",
      { flag: "wx" },
    );
    process.stdout.write(
      JSON.stringify({
        output: resolve(flags["--out"]),
        diagnostics: parsed.diagnostics,
      }) + "\n",
    );
    return 0;
  }
  if (!flags["--out-dir"] || flags["--out"])
    throw fail(
      "CLI_ARGUMENT",
      "/out-dir",
      "build requires --out-dir and does not accept --out.",
    );
  const destination = resolve(flags["--out-dir"]);
  try {
    await stat(destination);
    throw fail("OUTPUT_EXISTS", "/out-dir", "Use a new output directory.");
  } catch (error) {
    if (!hasErrorCode(error, "ENOENT")) throw error;
  }
  if (command === "preview") {
    if (flags["--chromium"] || flags["--timeout"])
      throw fail("CLI_ARGUMENT", "/", "preview requires only --source and --out-dir.");
    const preview = printPlantumlPreview(parsed.source);
    const stub = await readFile(join(packageRoot(import.meta.url), "skills", "locus-draw", "assets", "locus-map.puml"), "utf8");
    await mkdir(dirname(destination), { recursive: true });
    await mkdir(destination);
    await mkdir(join(destination, "artifacts"));
    await writeFile(join(destination, "artifacts/locus-map.puml"), stub, { flag: "wx" });
    await writeFile(join(destination, parsed.source.id + ".preview.puml"), preview, { flag: "wx" });
    process.stdout.write(JSON.stringify({ output: destination, diagnostics: parsed.diagnostics }) + "\n");
    return 0;
  }
  const { legacyBuild } = await import("../standalone/node/build.js");
  return legacyBuild(parsed, destination, {
    style,
    chromiumPath: flags["--chromium"] ?? (process.env.CHROMIUM_PATH || undefined),
    timeoutMs: flags["--timeout"] ? Number(flags["--timeout"]) : 60000,
  });
}
