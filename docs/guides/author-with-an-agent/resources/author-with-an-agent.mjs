import { Scene, SCENE_EPOCH, assertNativeBindings, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 42, now: SCENE_EPOCH, background: "#FFFFFF", style: "handwritten" });

scene.text(0, 0, "From JavaScript to editable diagrams", { size: 36, color: "#19333C" });
scene.text(0, 52, "Edit the script once. Rebuild every view from the same scene.", { size: 21, color: "#4E6972" });

function card(x, y, width, height, title, description, fill, border, ink = "#19333C") {
  const box = scene.rect(x, y, width, height, {
    color: border, strokeWidth: 2, roundness: { type: 3 },
  });
  box.backgroundColor = fill;
  const heading = scene.text(x + 18, y + 16, title, { width: width - 36, size: 26, color: ink });
  const body = scene.text(x + 18, y + 60, description, { width: width - 36, size: 20, color: ink });
  return scene.group([box, heading, body]).withBindingTarget(box);
}

const data = card(0, 118, 336, 138, "Project data", "Read the facts from a file\nor declare them in code.", "#ECF6F3", "#39796D");
const code = card(0, 302, 336, 138, "JavaScript source", "Use a template or compose\ncards and arrows directly.", "#ECF6F3", "#39796D");
const draw = card(433, 195, 290, 165, "Locus Draw", "Build a Scene with\neditable objects and\nbound connectors.", "#FFF3BF", "#A67C00");
const editable = card(820, 110, 322, 104, "Editable scene", "Open it in Excalidraw.", "#F0F3FA", "#606F98");
const image = card(820, 248, 322, 104, "PNG or SVG", "Embed it in a document.", "#F0F3FA", "#606F98");
const viewer = card(820, 386, 322, 104, "Interactive HTML", "Explore the diagram offline.", "#F0F3FA", "#606F98");

function connect(from, to, fromSlot, toSlot) {
  const { arrow } = layout.connectRouted(scene, from, to, {
    from: { side: "right", slot: fromSlot },
    to: { side: "left", slot: toSlot },
    path: "orthogonal", cornerRadius: 10, color: "#4E6972", strokeWidth: 2, bindings: true,
  });
  arrow.roughness = 1;
}

layout.connect(scene, data, code, { from: "bottom", to: "top", path: "straight", color: "#4E6972", bindings: true });
connect(code, draw, 0.5, 0.5);
connect(draw, editable, 0.2, 0.5);
connect(draw, image, 0.5, 0.5);
connect(draw, viewer, 0.8, 0.5);
assertNativeBindings(scene.elements);
await scene.export(process.argv[2] ?? "out/draw-overview");
