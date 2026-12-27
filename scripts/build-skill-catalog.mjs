#!/usr/bin/env node
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { checkCatalogSite, generateCatalogSite } from "./skill-catalog/catalog-site.mjs";
import {
  REPO_ROOT,
  generateDocsCatalog,
  generateStandaloneCatalog,
} from "./skill-catalog/catalog-lib.mjs";

export { checkCatalogSite, generateCatalogSite };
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
  --docs                      Generate README.md, catalog.json and index.html under docs/catalog (pure Node, no PlantUML).
  --check                     Verify docs/catalog/ is up to date with shipped categories, common cases, and custom packs.
  --standalone                Build a self-contained catalog with embedded PNGs, scenes, icons and guides.
  --site                      Build the static site, interactive examples and offline download in build/catalog-site.
  --check-site                Verify an existing site against the checkout. Use the same PlantUML setting as --site.
  (default, no mode flag)     Backward-compatible alias for --standalone --with-plantuml --with-demos (writes .reports/catalog.html or [output.html]).

Options:
  --out-dir <dir>             Output directory for the docs or site modes.
  --out <file>                Output HTML file for --standalone.
  --with-plantuml             Render native PlantUML PNGs (default for --site).
  --no-plantuml               Omit native PlantUML previews.
  --with-demos                Build and embed the two interactive library examples in the standalone file.
  --root <dir>                Repository root override (default: checkout root).
  -h, --help                  Show this help message.
`;

export function parseCatalogArgs(argv) {
  let mode = null;
  let outDir;
  let outFile;
  let root = REPO_ROOT;
  let withPlantuml;
  let withDemos = false;
  let help = false;
  const positional = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (["--docs", "--check", "--standalone", "--site", "--check-site"].includes(arg)) {
      if (mode && mode !== arg.slice(2)) throw new Error(`Conflicting modes: --${mode} and ${arg}`);
      mode = arg.slice(2);
    } else if (arg === "--with-demos") {
      withDemos = true;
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
  const site = effectiveMode === "site" || effectiveMode === "check-site";
  if (effectiveMode !== "standalone" && (positional.length || outFile)) {
    throw new Error(`Output files are only valid in --standalone mode (use --out-dir for --${effectiveMode}).`);
  }
  if (!site && effectiveMode !== "standalone" && withPlantuml !== undefined) {
    throw new Error("--with-plantuml/--no-plantuml are only valid in --standalone or site modes.");
  }
  if (effectiveMode !== "standalone" && withDemos) {
    throw new Error("--with-demos is only valid in --standalone mode. The site always includes live examples.");
  }
  if (effectiveMode === "standalone" && outDir) {
    throw new Error("--out-dir is only valid for docs and site modes (use --out for --standalone).");
  }

  // The original no-mode invocation is the full comparison report. Explicit --standalone
  // keeps the fast, pure-Node path unless the operator opts in to extra rendering.
  return {
    mode: effectiveMode,
    outDir,
    outputPath: outFile ?? positional[0],
    root: resolve(root),
    withPlantuml: withPlantuml ?? (site || mode === null),
    withDemos: withDemos || site || mode === null,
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

  if (options.mode === "site" || options.mode === "check-site") {
    const check = options.mode === "check-site";
    const result = await (check ? checkCatalogSite : generateCatalogSite)(options);
    console.log(`${check ? "Validated" : "Generated"} catalog site (${result.counts.categories} categories): ${result.outDir}`);
    return;
  }

  const result = await generateStandaloneCatalog({
    root: options.root,
    outputPath: options.outputPath,
    withPlantuml: options.withPlantuml,
    withDemos: options.withDemos,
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
