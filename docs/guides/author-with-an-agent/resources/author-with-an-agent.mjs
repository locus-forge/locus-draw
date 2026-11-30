import { Scene, SCENE_EPOCH, assertNativeBindings, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 42, now: SCENE_EPOCH, background: "#FFFFFF", style: "handwritten" });

scene.text(0, 0, "From code to editable diagrams", { size: 36, color: "#19333C" });
scene.text(0, 52, "Keep the source. Rebuild the scene. Share the PNG.", { size: 21, color: "#4E6972" });

function card(x, y, width, height, title, description, fill, border, ink = "#19333C") {
  const box = scene.rect(x, y, width, height, {
    color: border, strokeWidth: 2, roundness: { type: 3 },
  });
  box.backgroundColor = fill;
  const heading = scene.text(x + 18, y + 16, title, { width: width - 36, size: 26, color: ink });
  const body = scene.text(x + 18, y + 60, description, { width: width - 36, size: 20, color: ink });
  return scene.group([box, heading, body]).withBindingTarget(box);
}

const code = card(0, 120, 350, 140, "JavaScript / TypeScript", "Build from data or templates.\nUse the Scene API.", "#ECF6F3", "#39796D");
const text = card(0, 310, 350, 168, "PlantUML + extensions", "Reuse .puml sources.\nAdd optional grid placement,\ndetails and citations.", "#ECF6F3", "#39796D");
const draw = card(440, 216, 284, 156, "Locus Draw", "Compose, place and style.\nBuild editable elements.\nRender with Excalidraw.", "#FFF3BF", "#A67C00");
const editable = card(814, 120, 316, 140, "Editable Excalidraw", "Open the .excalidraw file.\nRefine shapes and labels.", "#F0F3FA", "#606F98");
const image = card(814, 310, 316, 140, "PNG for sharing", "Embed in docs and reports.\nRender the same scene.", "#F0F3FA", "#606F98");

function connect(from, to, fromSlot, toSlot) {
  const { arrow } = layout.connectRouted(scene, from, to, {
    from: { side: "right", slot: fromSlot },
    to: { side: "left", slot: toSlot },
    path: "orthogonal", cornerRadius: 10, color: "#4E6972", strokeWidth: 2, bindings: true,
  });
  arrow.roughness = 1;
}

connect(code, draw, 0.5, 0.25);
connect(text, draw, 0.5, 0.75);
connect(draw, editable, 0.25, 0.5);
connect(draw, image, 0.75, 0.5);
assertNativeBindings(scene.elements);
await scene.export(process.argv[2] ?? "out/draw-overview");
