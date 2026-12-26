import { join } from "node:path";
import { assetsMain } from "../assets/registry.js";
import { writeArchitectureSemanticRedraw, writeLocusDrawArchitecture } from "../authoring/examples.js";
import { readSemanticRedrawSpec, writeSemanticRedrawDiagram } from "../authoring/redraw/spec.js";
import { readTreeSpec, writeTreeSpecDiagram } from "../authoring/tree-spec.js";
import type { TreeLayoutRequest } from "../authoring/layout.js";

type ExampleName = "architecture-semantic-redraw" | "locus-draw-architecture";

const EXAMPLE_WRITERS: Record<ExampleName, (outDir?: string) => { excalidrawPath: string; elements: number; files: number }> = {
  "architecture-semantic-redraw": writeArchitectureSemanticRedraw,
  "locus-draw-architecture": writeLocusDrawArchitecture,
};

const EXAMPLE_DEFAULT_OUT_DIRS: Record<ExampleName, string> = {
  "architecture-semantic-redraw": join("examples", "out", "architecture-semantic-redraw"),
  "locus-draw-architecture": join("examples", "out", "baseline"),
};

/** Runs the asset, spec and example commands of `locus-draw`. */
export function authoringMain(argv = process.argv.slice(2)): number {
  const [command, ...rest] = argv;
  if (command === "assets") {
    return assetsMain(rest);
  }
  if (command === "example") {
    return exampleMain(rest);
  }
  if (command === "tree-spec") {
    return treeSpecMain(rest);
  }
  if (command === "semantic-redraw-spec") {
    return semanticRedrawSpecMain(rest);
  }
  printUsage();
  return command === "--help" || command === "-h" ? 0 : 2;
}

export function exampleMain(argv = process.argv.slice(2)): number {
  const args = parseExampleArgs(argv);
  if (!args.help && args.error) {
    console.error(`locus-draw example: ${args.error}`);
    printExampleUsage();
    return 2;
  }
  if (args.help || !args.name) {
    printExampleUsage();
    return args.help ? 0 : 2;
  }
  if (!isExampleName(args.name)) {
    console.error(`Unknown example: ${args.name}`);
    return 2;
  }

  try {
    const result = EXAMPLE_WRITERS[args.name](args.outDir ?? EXAMPLE_DEFAULT_OUT_DIRS[args.name]);
    console.log(JSON.stringify(result, null, 2));
    return 0;
  } catch (error) {
    console.error(`locus-draw example failed: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
}

export function treeSpecMain(argv = process.argv.slice(2)): number {
  const args = parseTreeSpecArgs(argv);
  if (!args.help && args.error) {
    console.error(`locus-draw tree-spec: ${args.error}`);
    printTreeSpecUsage();
    return 2;
  }
  if (args.help || !args.specPath || !args.outPath) {
    printTreeSpecUsage();
    return args.help ? 0 : 2;
  }

  try {
    const spec = readTreeSpec(args.specPath);
    if (args.layout) {
      spec.layout = args.layout;
    }
    const result = writeTreeSpecDiagram(spec, args.outPath);
    console.log(JSON.stringify(result, null, 2));
    return 0;
  } catch (error) {
    console.error(`locus-draw tree-spec failed: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
}

export function semanticRedrawSpecMain(argv = process.argv.slice(2)): number {
  const args = parseSemanticRedrawSpecArgs(argv);
  if (!args.help && args.error) {
    console.error(`locus-draw semantic-redraw-spec: ${args.error}`);
    printSemanticRedrawSpecUsage();
    return 2;
  }
  if (args.help || !args.specPath || !args.outPath) {
    printSemanticRedrawSpecUsage();
    return args.help ? 0 : 2;
  }

  try {
    const spec = readSemanticRedrawSpec(args.specPath);
    const result = writeSemanticRedrawDiagram(spec, args.outPath, {
      failOnDirectionMismatch: args.strictEdgeDirections,
    });
    console.log(JSON.stringify(result, null, 2));
    return 0;
  } catch (error) {
    console.error(`locus-draw semantic-redraw-spec failed: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
}

interface ParsedTreeSpecArgs {
  specPath: string | null;
  outPath: string | null;
  layout: TreeLayoutRequest | null;
  help: boolean;
  error: string | null;
}

interface ParsedSemanticRedrawSpecArgs {
  specPath: string | null;
  outPath: string | null;
  strictEdgeDirections: boolean;
  help: boolean;
  error: string | null;
}

interface ParsedExampleArgs {
  name: string | null;
  outDir: string | null;
  help: boolean;
  error: string | null;
}

// Every parser rejects unknown options, missing option values, and extra
// positional arguments, so a removed option such as --png cannot succeed silently.
function optionValue(argv: string[], index: number, option: string, errors: string[]): string | null {
  const value = argv[index + 1];
  if (value === undefined || value.startsWith("-")) {
    errors.push(`${option} requires a value`);
    return null;
  }
  return value;
}

function finishPositional(positional: string[], errors: string[]): string | null {
  if (positional.length > 1) {
    errors.push(`Unexpected argument: ${positional[1]}`);
  }
  return positional[0] ?? null;
}

function parseExampleArgs(argv: string[]): ParsedExampleArgs {
  const args: ParsedExampleArgs = { name: null, outDir: null, help: false, error: null };
  const positional: string[] = [];
  const errors: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--out-dir") {
      args.outDir = optionValue(argv, index, arg, errors);
      index += 1;
    } else if (arg === "--help" || arg === "-h") {
      args.help = true;
    } else if (arg.startsWith("-")) {
      errors.push(`Unknown option: ${arg}`);
    } else {
      positional.push(arg);
    }
  }
  args.name = finishPositional(positional, errors);
  args.error = errors[0] ?? null;
  return args;
}

function isExampleName(value: string | null): value is ExampleName {
  return value === "architecture-semantic-redraw" || value === "locus-draw-architecture";
}

function parseTreeSpecArgs(argv: string[]): ParsedTreeSpecArgs {
  const args: ParsedTreeSpecArgs = { specPath: null, outPath: null, layout: null, help: false, error: null };
  const positional: string[] = [];
  const errors: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--out") {
      args.outPath = optionValue(argv, index, arg, errors);
      index += 1;
    } else if (arg === "--layout") {
      const value = optionValue(argv, index, arg, errors);
      index += 1;
      if (value !== null) {
        args.layout = parseTreeSpecLayout(value);
        if (args.layout === null) {
          errors.push(`Unknown tree-spec layout: ${value}`);
        }
      }
    } else if (arg === "--help" || arg === "-h") {
      args.help = true;
    } else if (arg.startsWith("-")) {
      errors.push(`Unknown option: ${arg}`);
    } else {
      positional.push(arg);
    }
  }
  args.specPath = finishPositional(positional, errors);
  args.error = errors[0] ?? null;
  return args;
}

function parseSemanticRedrawSpecArgs(argv: string[]): ParsedSemanticRedrawSpecArgs {
  const args: ParsedSemanticRedrawSpecArgs = {
    specPath: null,
    outPath: null,
    strictEdgeDirections: false,
    help: false,
    error: null,
  };
  const positional: string[] = [];
  const errors: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--out") {
      args.outPath = optionValue(argv, index, arg, errors);
      index += 1;
    } else if (arg === "--strict-edge-directions") {
      args.strictEdgeDirections = true;
    } else if (arg === "--help" || arg === "-h") {
      args.help = true;
    } else if (arg.startsWith("-")) {
      errors.push(`Unknown option: ${arg}`);
    } else {
      positional.push(arg);
    }
  }
  args.specPath = finishPositional(positional, errors);
  args.error = errors[0] ?? null;
  return args;
}

function parseTreeSpecLayout(value: string): ParsedTreeSpecArgs["layout"] {
  if (
    value === "auto"
    || value === "tree"
    || value === "wide-tree"
    || value === "process-flow"
    || value === "horizontal-tree"
    || value === "roadmap-tree"
    || value === "mind-map"
    || value === "left-right-tree"
    || value === "wbs-tree"
    || value === "indented-task-tree"
  ) {
    return value;
  }
  return null;
}

function printUsage(): void {
  console.log(`Asset, spec and example commands:
  locus-draw assets <command> [options]
  locus-draw example <name> [--out-dir DIR]
  locus-draw tree-spec spec.json --out output.excalidraw
  locus-draw semantic-redraw-spec spec.json --out output.excalidraw
`);
}

function printExampleUsage(): void {
  console.log(`Usage: locus-draw example <name> [options]

Examples:
  architecture-semantic-redraw
  locus-draw-architecture

Options:
  --out-dir DIR       Output directory, defaults to the selected example path
`);
}

function printTreeSpecUsage(): void {
  console.log(`Usage: locus-draw tree-spec spec.json --out output.excalidraw [--layout auto|tree|wide-tree|process-flow|horizontal-tree|roadmap-tree|mind-map|wbs-tree|indented-task-tree]

The JSON spec uses { title, subtitle, layout, root, secondaryEdges, sidecars, options }.
Use this command when a weak/local model should fill data instead of writing a full script.
The default auto layout uses a top-down tree. Choose roadmap-tree for a central topic with branches on both sides, mind-map for one topic in pills (left-to-right by default, or top-down with options.direction "vertical"), horizontal-tree for compact left-to-right open-leaf trees, wbs-tree for top-down groups with stacked leaves, indented-task-tree for narrow task lists, or process-flow for alternating rows.
`);
}

function printSemanticRedrawSpecUsage(): void {
  console.log(`Usage: locus-draw semantic-redraw-spec spec.json --out output.excalidraw [--strict-edge-directions]

The JSON spec uses { title, subtitle, layout, sections, edges }.
Use this command when a weak/local model should identify architecture sections, finite semantic figures, legacy icon cards, and edges without writing TypeScript.
Explicit figures are card, bullets, badge, actor, store, queue, decision, or note; the renderer owns their presentation.
The renderer validates recipe content, connectable endpoints, decision outcomes, legacy bullets/icons, duplicate section order, and repeated one-icon output before writing.
Declared edge directions are advisory by default; the renderer infers geometry and reports mismatches as warnings. Use --strict-edge-directions to fail on mismatches.
`);
}
