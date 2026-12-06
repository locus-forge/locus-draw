#!/usr/bin/env node
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  REPO_ROOT,
  generateDocsCatalog,
  generateStandaloneCatalog,
} from "./skill-catalog/catalog-lib.mjs";

export {
  GENERATED_DOCS_CATALOG_PATHS,
  REPO_ROOT,
  buildDocsCatalogPayload,
  collectCatalogData,
  generateDocsCatalog,
  generateStandaloneCatalog,
  renderDocsCatalog,
  resolveDefaultReportOutput,
} from "./skill-catalog/catalog-lib.mjs";

const USAGE = `Usage: node scripts/build-skill-catalog.mjs [options] [output.html]

Modes:
  --docs                      Generate lightweight docs/catalog/catalog.json and docs/catalog/index.html (pure Node, no PlantUML).
  --check                     Verify docs/catalog/ is up to date with shipped categories, common cases, and custom packs.
  --standalone                Build an offline single-file HTML comparison bundle (embedded PNGs & scenes).
  (default, no mode flag)     Backward-compatible alias for --standalone --with-plantuml (writes .reports/catalog.html or [output.html]).

Options:
  --out-dir <dir>             Output directory for --docs or --check (default: docs/catalog).
  --out <file>                Output HTML file for --standalone.
  --with-plantuml             Render live native PlantUML PNGs in --standalone mode.
  --no-plantuml               Skip native PlantUML rendering in default standalone mode.
  --root <dir>                Repository root override (default: checkout root).
  -h, --help                  Show this help message.
`;

export function parseCatalogArgs(argv) {
  let mode = null;
  let outDir;
  let outFile;
  let root = REPO_ROOT;
  let withPlantuml;
  let help = false;
  const positional = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--docs") {
      if (mode && mode !== "docs") throw new Error(`Conflicting modes: --${mode} and --docs`);
      mode = "docs";
    } else if (arg === "--check") {
      if (mode && mode !== "check") throw new Error(`Conflicting modes: --${mode} and --check`);
      mode = "check";
    } else if (arg === "--standalone") {
      if (mode && mode !== "standalone") throw new Error(`Conflicting modes: --${mode} and --standalone`);
      mode = "standalone";
    } else if (arg === "--with-plantuml") {
      withPlantuml = true;
    } else if (arg === "--no-plantuml") {
      withPlantuml = false;
    } else if (arg === "--out-dir") {
      outDir = argv[++i];
      if (!outDir || outDir.startsWith("-")) throw new Error("--out-dir requires a directory path");
    } else if (arg === "--out") {
      outFile = argv[++i];
      if (!outFile || outFile.startsWith("-")) throw new Error("--out requires a file path");
    } else if (arg === "--root") {
      root = argv[++i];
      if (!root || root.startsWith("-")) throw new Error("--root requires a directory path");
    } else if (arg === "-h" || arg === "--help") {
      help = true;
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    } else {
      positional.push(arg);
    }
  }

  if (positional.length > 1) {
    throw new Error(`Unexpected extra arguments: ${positional.slice(1).join(" ")}`);
  }

  const effectiveMode = mode ?? "standalone";
  if ((effectiveMode === "docs" || effectiveMode === "check") && positional.length) {
    throw new Error(`Positional output file is only valid in --standalone mode (use --out-dir for --${effectiveMode}).`);
  }
  if ((effectiveMode === "docs" || effectiveMode === "check") && outFile) {
    throw new Error(`--out is only valid in --standalone mode (use --out-dir for --${effectiveMode}).`);
  }
  if ((effectiveMode === "docs" || effectiveMode === "check") && withPlantuml !== undefined) {
    throw new Error(`--with-plantuml/--no-plantuml are only valid in --standalone mode.`);
  }
  if (effectiveMode === "standalone" && outDir) {
    throw new Error("--out-dir is only valid with --docs or --check (use --out for --standalone).");
  }

  // Default invocation with no mode flag preserves the documented maintainer flow
  // (`node scripts/build-skill-catalog.mjs [output.html]`), which includes PlantUML native PNGs.
  // Explicit `--standalone` is pure-Node unless `--with-plantuml` is passed.
  const effectiveWithPlantuml =
    withPlantuml !== undefined ? withPlantuml : mode === null;

  return {
    mode: effectiveMode,
    outDir,
    outputPath: outFile ?? positional[0],
    root: resolve(root),
    withPlantuml: effectiveWithPlantuml,
    help,
  };
}

export async function runCli(argv = process.argv.slice(2)) {
  const options = parseCatalogArgs(argv);
  if (options.help) {
    console.log(USAGE.trimEnd());
    return;
  }

  if (options.mode === "docs" || options.mode === "check") {
    const result = await generateDocsCatalog({
      root: options.root,
      outDir: options.outDir,
      check: options.mode === "check",
    });
    const verb = options.mode === "check" ? "Validated" : "Generated";
    const { categories, commonCases, renderers, libraries, customPacks } = result.counts;
    console.log(
      `${verb} docs catalog (${categories} categories, ${commonCases} common cases, ${renderers} renderers, ${libraries} Library v1, ${customPacks} custom packs): ${result.outDir}`,
    );
    return;
  }

  const result = await generateStandaloneCatalog({
    root: options.root,
    outputPath: options.outputPath,
    withPlantuml: options.withPlantuml,
  });
  const { categories, commonCases, libraries, customPacks } = result.counts;
  console.log(
    `${categories} diagram categories, ${commonCases} common-case patterns, ${libraries} Library v1, ${customPacks} custom packs${result.withPlantuml ? " (with native PlantUML)" : ""}: ${result.output}`,
  );
}

const SCRIPT_PATH = fileURLToPath(import.meta.url);
if (process.argv[1] && resolve(process.argv[1]) === SCRIPT_PATH) {
  runCli().catch((error) => {
    console.error(`build-skill-catalog: ${error.message}`);
    process.exitCode = 1;
  });
}
