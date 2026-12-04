import {
  Bounds,
  PlacedBlock,
  SCENE_EPOCH,
  Scene,
  assertNativeBindings,
  boundsFor,
  layout,
  measureText,
} from "@locus-forge/locus-draw";

const scene = new Scene({ style: "handwritten", seed: 211, now: SCENE_EPOCH, background: "#ffffff" });

const ink = "#193540";
const muted = "#48616d";

const amber = { fill: "#fef5db", stroke: "#b45309", text: "#7c2d12" };
const teal = { fill: "#edf7f3", stroke: "#2c7a69", text: "#1c5448", soft: "#d9efe7" };
const indigo = { fill: "#eef2fb", stroke: "#495ca3", text: "#2e3d75", soft: "#dfe6f7" };
const parchment = { fill: "#fcfaf4", stroke: "#9c8563", text: "#6f532c" };
const coral = { fill: "#fff4e6", stroke: "#c26a1b", text: "#8a4208" };
const sky = { fill: "#edf6fc", stroke: "#25638f", text: "#184666" };
const emerald = { fill: "#e6f7ef", stroke: "#1f7a55", text: "#145339" };

function rectCard(x, y, width, height, title, body, palette, { cornerRadius = 11, roughness = 0.5 } = {}) {
  const box = scene.rect(x, y, width, height, {
    color: palette.stroke,
    backgroundColor: palette.fill,
    fillStyle: "solid",
    strokeWidth: 1.7,
    roughness,
    cornerRadius,
  });
  const heading = scene.text(x + 15, y + 12, title, {
    width: width - 30,
    size: 18,
    color: ink,
    lineHeight: 1.2,
  });
  const copy = scene.text(x + 15, y + 44, body, {
    width: width - 30,
    size: 15,
    color: muted,
    lineHeight: 1.28,
  });
  scene.group([box, heading, copy]);
  return new PlacedBlock([box, heading, copy], boundsFor([box])).withBindingTarget(box);
}

function artifactCard(x, y, width, height, title, body, palette) {
  const box = scene.rect(x, y, width, height, {
    color: palette.stroke,
    backgroundColor: palette.fill,
    fillStyle: "solid",
    strokeWidth: 1.7,
    roughness: 0.5,
    cornerRadius: 10,
  });
  const glyph = layout.fileGlyph(scene, x + 15, y + 15, {
    size: 20,
    color: palette.stroke,
    backgroundColor: "#ffffff",
    accentColor: palette.stroke,
    group: false,
  });
  const heading = scene.text(x + 41, y + 12, title, {
    width: width - 54,
    size: 18,
    color: palette.text,
    lineHeight: 1.2,
  });
  const copy = scene.text(x + 15, y + 44, body, {
    width: width - 30,
    size: 15,
    color: muted,
    lineHeight: 1.26,
  });
  const els = [box, ...glyph.elements, heading, copy];
  scene.group(els);
  return new PlacedBlock(els, boundsFor([box])).withBindingTarget(box);
}

function textLabel(x, y, text, { size = 15, color = muted, align = "left", width } = {}) {
  const w = width ?? Math.ceil(measureText(text, { size, family: 5 }).width) + 22;
  return scene.text(x, y, text, { size, color, align, width: w, lineHeight: 1.22 });
}

// Header
scene.text(28, 16, "Authoring a diagram with Locus Draw", { size: 33, color: ink });
scene.text(28, 61, "Start from PlantUML or JS/TS, inspect both outputs, and revise the source.", {
  size: 18,
  color: muted,
});

// Background frame grouping the two authoring sources as the durable truth
const sourceZoneRect = scene.rect(282, 106, 266, 376, {
  color: "#9aaeb8",
  backgroundColor: "#f8fbfc",
  fillStyle: "solid",
  strokeWidth: 1.4,
  dashed: true,
  roughness: 0.4,
  cornerRadius: 14,
});
const sourceZoneLabel = scene.text(298, 117, "1. Authoring source", {
  width: 234,
  size: 16,
  color: muted,
});
const sourceZone = new PlacedBlock([sourceZoneRect, sourceZoneLabel], boundsFor([sourceZoneRect]))
  .withBindingTarget(sourceZoneRect);

// Right inspection hub frame (placed before its child cards so it stays behind them)
const inspectZoneRect = scene.rect(892, 106, 304, 376, {
  color: parchment.stroke,
  backgroundColor: parchment.fill,
  fillStyle: "solid",
  strokeWidth: 1.6,
  dashed: true,
  roughness: 0.45,
  cornerRadius: 14,
});
const inspectZoneLabel = scene.text(910, 117, "3. Inspect both outputs", {
  width: 268,
  size: 17,
  color: parchment.text,
});
const inspectZone = new PlacedBlock([inspectZoneRect, inspectZoneLabel], boundsFor([inspectZoneRect]))
  .withBindingTarget(inspectZoneRect);

// Left decision diamond
const diamondShape = scene.diamond(28, 218, 184, 152, {
  color: amber.stroke,
  backgroundColor: amber.fill,
  fillStyle: "solid",
  strokeWidth: 1.9,
  roughness: 0.6,
});
const diamondLabel = scene.text(48, 269, "Starting\npoint?", {
  width: 144,
  size: 19,
  color: amber.text,
  align: "center",
  lineHeight: 1.2,
});
scene.group([diamondShape, diamondLabel]);
const startDiamond = new PlacedBlock([diamondShape, diamondLabel], boundsFor([diamondShape]))
  .withBindingTarget(diamondShape);

// Upper track: PlantUML
layout.pill(scene, 594, 112, "2. Build via CLI", {
  fontSize: 13,
  color: teal.stroke,
  backgroundColor: teal.soft,
  textColor: teal.text,
  cornerRadius: 8,
});
const pumlSource = rectCard(
  298, 148, 234, 114,
  "Write or reuse .puml",
  "Keep plain PlantUML, or\nadd Draw grid and details.",
  teal,
);
const pumlBuild = rectCard(
  594, 148, 244, 114,
  "Run locus-draw build",
  "Writes scene, PNG, grid,\nand checks to a fresh dir.",
  teal,
);

// Lower track: JS/TS
layout.pill(scene, 594, 298, "2. Export via JS / TS", {
  fontSize: 13,
  color: indigo.stroke,
  backgroundColor: indigo.soft,
  textColor: indigo.text,
  cornerRadius: 8,
});
const jsSource = rectCard(
  298, 334, 234, 114,
  "Compose .mjs or .ts",
  "Pick a strict template,\nlayout helper, or Scene.",
  indigo,
);
const jsExport = rectCard(
  594, 334, 244, 114,
  "Call Scene.export()",
  "Exports scene, PNG, and\ndiagnostics via Chromium.",
  indigo,
);
scene.text(594, 456, "Or Scene.write() for .excalidraw only", {
  width: 266,
  size: 13.5,
  color: indigo.text,
});

// Two artifacts inside the inspection hub
artifactCard(
  910, 148, 268, 104,
  "Editable .excalidraw",
  "Open in Excalidraw to check\nbindings and refine layout.",
  coral,
);
artifactCard(
  910, 268, 268, 104,
  "Rendered .png",
  "Verify labels, crossings,\nand reader clarity.",
  sky,
);

// Terminal "ready" outcome banner inside the inspection hub
const readyBox = scene.rect(910, 390, 268, 68, {
  color: emerald.stroke,
  backgroundColor: emerald.fill,
  fillStyle: "solid",
  strokeWidth: 1.7,
  roughness: 0.45,
  cornerRadius: 10,
});
const readyText = scene.text(922, 401, "Looks clear? Share the PNG\nand keep the source.", {
  width: 244,
  size: 15,
  color: emerald.text,
  align: "center",
  lineHeight: 1.25,
});
scene.group([readyBox, readyText]);

// Decision -> Authoring source connectors
layout.connectRouted(scene, startDiamond, pumlSource, {
  from: "top",
  to: "left",
  path: "orthogonal",
  cornerRadius: 14,
  bindings: true,
  color: teal.stroke,
  strokeWidth: 1.8,
});
textLabel(132, 174, "Have .puml", { size: 15, color: teal.text });

layout.connectRouted(scene, startDiamond, jsSource, {
  from: "bottom",
  to: "left",
  path: "orthogonal",
  cornerRadius: 14,
  bindings: true,
  color: indigo.stroke,
  strokeWidth: 1.8,
});
textLabel(132, 400, "Custom layout\nor data", { size: 15, color: indigo.text });

// Source -> Build/Export connectors
layout.connect(scene, pumlSource, pumlBuild, {
  from: "right",
  to: "left",
  path: "straight",
  bindings: true,
  color: teal.stroke,
  strokeWidth: 1.8,
});
layout.connect(scene, jsSource, jsExport, {
  from: "right",
  to: "left",
  path: "straight",
  bindings: true,
  color: indigo.stroke,
  strokeWidth: 1.8,
});

// Build/Export -> Inspection Hub connectors
layout.connectRouted(scene, pumlBuild, inspectZone, {
  from: "right",
  to: "left",
  path: "orthogonal",
  cornerRadius: 12,
  bindings: true,
  color: teal.stroke,
  strokeWidth: 1.8,
});
layout.connectRouted(scene, jsExport, inspectZone, {
  from: "right",
  to: "left",
  path: "orthogonal",
  cornerRadius: 12,
  bindings: true,
  color: indigo.stroke,
  strokeWidth: 1.8,
});

// Bottom revision loop: Inspection Hub -> Authoring Source frame
layout.connectRouted(scene, inspectZone, sourceZone, {
  from: "bottom",
  to: "bottom",
  path: "outer",
  outerSide: "bottom",
  outerGap: 58,
  routeBounds: new Bounds(282, 106, 914, 376),
  cornerRadius: 16,
  dashed: true,
  bindings: true,
  color: amber.stroke,
  strokeWidth: 1.9,
});

// Callout pill centered on the bottom feedback loop rail
const loopText = "Needs changes? Revise source & rebuild into a fresh dir";
const loopW = Math.ceil(measureText(loopText, { size: 14, family: 5 }).width) + 34;
const loopCenterX = (sourceZone.bounds.centerX + inspectZone.bounds.centerX) / 2;
const loopPill = layout.pill(scene, Math.round(loopCenterX - loopW / 2), 524, loopText, {
  fontSize: 14,
  paddingX: 14,
  paddingY: 6,
  color: amber.stroke,
  backgroundColor: amber.fill,
  textColor: amber.text,
  strokeWidth: 1.4,
  cornerRadius: 9,
});

// Ground-truth author rule below the loop
scene.text(
  282,
  loopPill.bounds.bottom + 14,
  "Source stays the truth: manual edits in .excalidraw stay on the canvas and do not sync back into .puml or JS/TS.",
  {
    width: 914,
    size: 15,
    color: muted,
    align: "center",
  },
);

assertNativeBindings(scene.elements);
await scene.export(process.argv[2] ?? "out/author-workflow", { overwrite: true });
