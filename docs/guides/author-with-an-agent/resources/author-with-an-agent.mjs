import { Scene, SCENE_EPOCH, assertNativeBindings, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 42, now: SCENE_EPOCH, background: "#FFFFFF" });

function card(x, y, width, height, title, description, fill, border, ink = "#19333C") {
  const box = scene.rect(x, y, width, height, {
    color: border, strokeWidth: 2, roundness: { type: 3 },
  });
  box.backgroundColor = fill;
  box.roughness = 0;
  const heading = scene.text(x + 17, y + 15, title, { width: width - 34, size: 24, family: 2, color: ink });
  const body = scene.text(x + 17, y + 55, description, { width: width - 34, size: 17, family: 2, color: ink });
  return scene.group([box, heading, body]).withBindingTarget(box);
}

const text = card(0, 0, 286, 116, "PlantUML", "Write a .puml diagram.\nRun locus-draw build.", "#ECF6F3", "#39796D");
const code = card(0, 155, 286, 116, "JavaScript / TypeScript", "Compose a scene from data.\nCall Scene.export().", "#ECF6F3", "#39796D");
const draw = card(372, 69, 252, 134, "Locus Draw", "Build editable elements.\nRender with Excalidraw.", "#193E4B", "#193E4B", "#FFFFFF");
const editable = card(710, 0, 267, 116, "Editable scene", "Open the .excalidraw file.\nMove shapes and arrows.", "#F0F3FA", "#606F98");
const image = card(710, 155, 267, 116, "PNG image", "Share the diagram or\nembed it in documentation.", "#F0F3FA", "#606F98");

function connect(from, to, fromSlot, toSlot) {
  const { arrow } = layout.connectRouted(scene, from, to, {
    from: { side: "right", slot: fromSlot },
    to: { side: "left", slot: toSlot },
    path: "orthogonal", cornerRadius: 10, color: "#4E6972", strokeWidth: 2, bindings: true,
  });
  arrow.roughness = 0;
}

connect(text, draw, 0.5, 0.25);
connect(code, draw, 0.5, 0.75);
connect(draw, editable, 0.25, 0.5);
connect(draw, image, 0.75, 0.5);
assertNativeBindings(scene.elements);
await scene.export(process.argv[2] ?? "out/draw-overview");
