import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../skills/locus-draw/assets/", import.meta.url));
const [directory, ...filters] = process.argv.slice(2);
if (!directory || !process.env.CHROMIUM_PATH) {
  throw new Error("Set CHROMIUM_PATH and supply a new output directory followed by optional groups or paths.");
}
const out = resolve(directory);
mkdirSync(dirname(out), { recursive: true });
mkdirSync(out);
const selected = new Set();
const render = [];
const run = (...args) => execFileSync(process.execPath, args, { stdio: "inherit" });
for (const path of readdirSync(root, { recursive: true }).sort()) {
  const source = path.replaceAll("\\", "/");
  if (!/\.(?:mjs|puml)$/.test(source) || !source.includes("/") || source.endsWith("/measure.mjs")) continue;
  const matches = filters.filter(f => source === f || source.startsWith(f + "/"));
  if (filters.length && !matches.length) continue;
  for (const match of matches) selected.add(match);
  const input = join(root, path);
  const base = source === "examples/minimal.mjs" ? "examples/minimal-js" : source.replace(/\.[^.]+$/, "");
  const dest = join(out, base);
  mkdirSync(dirname(dest), { recursive: true });
  const svg = source.includes("/svg-reuse/");
  if (source.endsWith(".puml")) {
    const transfer = source.startsWith("types/") || svg;
    run("dist/bin/locus-draw.js", "build", "--source", input, "--out-dir", dest + ".build",
      "--chromium", process.env.CHROMIUM_PATH,
      ...(!transfer ? ["--mode", "legacy", "--style", "default"] : svg ? ["--svg", "--style", "handwritten"] : []));
    if (source.startsWith("types/")) {
      const native = execFileSync(process.env.LOCUS_DRAW_PLANTUML ?? "plantuml", ["--no-error-image", "-tpng", "-pipe"], {
        cwd: dirname(input), input: readFileSync(input), maxBuffer: 16 * 1024 * 1024,
      });
      if (!native.length) throw new Error(`Missing native preview for ${source}`);
      writeFileSync(join(dirname(dest), "native.png"), native);
    }
  } else if (source.startsWith("common-cases/") || svg) {
    const fragment = join(dirname(dest), "fragment.svg");
    const args = svg ? [existsSync(fragment) ? fragment : join(dirname(input), "fragment.svg")] : [];
    run(input, ...args, dest + ".build");
  } else {
    run(input, dest + ".excalidraw");
    render.push(dest + ".excalidraw");
    if (source === "types/pyramid/draw-code.mjs") {
      const funnel = join(dirname(dest), "funnel.excalidraw");
      run(input, "--funnel", funnel);
      render.push(funnel);
    }
    continue;
  }
  const files = readdirSync(dest + ".build");
  for (const ext of svg ? ["png", "excalidraw", "svg"] : ["png", "excalidraw"]) {
    const outputs = files.filter(file => file.endsWith("." + ext));
    if (outputs.length !== 1) throw new Error(`Expected one ${ext} for ${source}, found ${outputs}`);
    renameSync(join(dest + ".build", outputs[0]), dest + "." + ext);
  }
}
for (const filter of filters) if (!selected.has(filter)) throw new Error(`Unknown example selection: ${filter}`);
if (render.length) run("scripts/render-skill-scenes.mjs", ...render);
