import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { assertNativeBindings, measureText, Scene } from "@locus-forge/locus-draw";

const output = process.argv[2] ?? import.meta.dirname;
mkdirSync(output, { recursive: true });

const names = {
  cli: "CLI",
  node: "Node export",
  source: "Source v1",
  transfer: "PlantUML transfer",
  runtime: "PlantUML",
  browser: "Browser export",
  authoring: "JS/TS authoring",
  files: "Output folder",
};
const ink = "#142638";
const muted = "#43586a";
const blue = "#205b9a";
const violet = "#624689";
const paper = "#f0f5fa";
const white = "#ffffff";

function text(scene, x, y, value, size, options = {}) {
  scene.text(x, y, value, { family: 2, size, color: ink, ...options });
}

function frame(scene, x, y, width, height, stroke, fill, dashed = false) {
  const shape = scene.rect(x, y, width, height, { color: stroke, dashed, strokeWidth: 1 });
  shape.backgroundColor = fill;
  shape.roughness = 0;
}

function arrow(scene, points, { color = blue, dashed = false } = {}) {
  const route = scene.arrow(points, { color, strokeWidth: 2, dashed, roundness: null });
  route.roughness = 0;
}

const components = new Scene({ seed: 15, now: 0, background: white });

function component(x, y, width, height, name, detail, stroke = blue, fill = paper) {
  frame(components, x, y, width, height, stroke, fill);
  text(components, x + 15, y + 11, name, 24, { color: stroke });
  text(components, x + 15, y + 44, detail, 20);
}

function link(points, label, x, y, options) {
  arrow(components, points, options);
  text(components, x, y, label, 19, { color: options?.color ?? blue });
}

text(components, 18, 14, "Locus Draw build paths", 39);
frame(components, 231, 89, 1142, 580, "#8b9cac", "#f8fafc", true);
text(components, 262, 103, "@locus-forge/locus-draw", 20, { color: muted });

component(264, 145, 664, 86, names.cli, "Command, options and build mode");
component(1008, 145, 326, 86, names.authoring, "Scene, layouts and templates", violet, "#f3eff9");
component(264, 309, 342, 102, names.node, "Build, browser session\nand artifact publication");
component(669, 309, 259, 102, names.source, "Parse, validate and project\nthe legacy source model");
component(264, 505, 342, 110, names.transfer, "SVG pages to editable elements\nGrid placement and details");
component(669, 505, 259, 110, names.browser, "Convert, restore\nand export PNG");
component(33, 505, 154, 110, names.runtime, "Graphviz\nbackend", muted, white);
component(264, 739, 664, 87, names.files, "Scene, PNG and files for the chosen route", muted, white);

link([[412, 233], [412, 307]], "Build request", 424, 258);
link([[782, 233], [782, 307]], "Admit v1 source", 795, 258);
link([[412, 413], [412, 503]], "Render pages", 282, 449);
link([[553, 413], [553, 465], [795, 465], [795, 503]], "Placed page or v1 model", 573, 435);
link([[262, 539], [189, 539]], "PUML", 196, 512);
link([[189, 585], [262, 585]], "SVG", 196, 557, { color: muted, dashed: true });
link([[262, 354], [18, 354], [18, 779], [262, 779]], "Publish all files", 36, 750);
link([[1171, 233], [1171, 779], [930, 779]], "Scene.write()", 1191, 707, { color: violet });

const sequence = new Scene({ seed: 18, now: 0, background: white });
text(sequence, 18, 14, "Default PlantUML transfer", 39);

const lifelines = [
  [names.cli, 104],
  [names.node, 308],
  [names.transfer, 512],
  [names.runtime, 716],
  [names.browser, 920],
  [names.files, 1124],
];
for (const [label, center] of lifelines) {
  frame(sequence, center - 94, 86, 188, 51, blue, paper);
  text(sequence, center - 89, 101, label, 19, { width: 178, align: "center" });
  const line = sequence.line([[center, 144], [center, 766]], {
    color: "#8b9cac",
    strokeWidth: 1,
    dashed: true,
  });
  line.roughness = 0;
}

const messages = [
  [0, 1, "Build .puml"],
  [1, 2, "Render pages"],
  [2, 3, "Run PlantUML"],
  [3, 2, "SVG pages", true],
  [2, 1, "Ordered SVGs", true],
  [1, 2, "Convert and place"],
  [2, 1, "Page + records", true],
  [1, 4, "Restore and export each page"],
  [4, 1, "Restored scenes and PNGs", true],
  [1, 5, "Publish after confirming details"],
];
for (const [index, [from, to, label, returns]] of messages.entries()) {
  const [, start] = lifelines[from];
  const [, finish] = lifelines[to];
  const y = 191 + index * 59;
  const direction = Math.sign(finish - start);
  const color = returns ? muted : blue;
  arrow(sequence, [[start + direction * 4, y], [finish - direction * 4, y]], { color, dashed: returns });
  const caption = `${index + 1}. ${label}`;
  const width = Math.min(Math.abs(finish - start) - 14, measureText(caption, { size: 19 }).width + 12);
  const left = (start + finish - width) / 2;
  if (Math.abs(to - from) > 1) frame(sequence, left, y - 30, width, 26, white, white);
  text(sequence, left, y - 29, caption, 19, {
    width,
    align: "center",
    color,
  });
}

for (const [scene, filename] of [[components, "draw-components"], [sequence, "draw-transfer"]]) {
  assertNativeBindings(scene.elements);
  scene.write(join(output, `${filename}.excalidraw`));
}
