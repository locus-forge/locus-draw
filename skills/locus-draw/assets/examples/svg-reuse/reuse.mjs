import { readFileSync } from "node:fs";
import { SCENE_EPOCH, Scene } from "@locus-forge/locus-draw";

const [fragment, output] = process.argv.slice(2);
if (!fragment || !output) throw new Error("Usage: node reuse.mjs <fragment.svg> <new-output-directory>");

// Only width and height affect the placement size. Keep their ratio at 1.5×.
const svg = readFileSync(fragment);
const viewBox = svg.toString("utf8").match(/<svg\b[^>]*\bviewBox="([^"]+)"/)?.[1];
const bounds = viewBox?.trim().split(/[\s,]+/).map(Number);
if (bounds?.length !== 4 || !bounds.every(Number.isFinite) || bounds[2] <= 0 || bounds[3] <= 0) {
  throw new Error("Expected an SVG exported by Draw with a positive viewBox.");
}
const width = bounds[2] * 1.5;
const height = bounds[3] * 1.5;
const scene = new Scene({ style: "handwritten", now: SCENE_EPOCH });
scene.text(0, 0, "Request flow reused in two places", { size: 22 });
scene.text(0, 44, "Frontend", { size: 17 });
scene.text(width + 36, 44, "Mobile", { size: 17 });

scene.embedSvgData(svg, 0, 76, width, height);
scene.embedSvgData(svg, width + 36, 76, width, height);

await scene.export(output, { svg: true });
