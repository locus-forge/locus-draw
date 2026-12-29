// Purpose: Trace a setting from a JavaScript file to the resulting reservation diagram.
// Output format: PNG and editable Excalidraw scene.
// Composition: File tree, command and actual result with a side note.
// Authored with: Locus Draw 0.10.0
import { Scene, SCENE_EPOCH, assertNativeBindings, layout, translate } from "@locus-forge/locus-draw";
import { folders } from "./folders.mjs";
import { holdMinutes } from "./settings.mjs";
import { reservation } from "./seat.mjs";

const scene = new Scene({ style: "default", seed: 42, now: SCENE_EPOCH });
const files = folders(scene);
const right = files.block.bounds.right + 100;
const command = layout.pill(scene, right, files.ports.script.bounds.centerY - 27, "node seat.mjs out", {
  family: 3, fontSize: 20, minWidth: 280, height: 54, color: "#162e49", backgroundColor: "#162e49", textColor: "#ffffff",
});
scene.text(right, files.block.bounds.top + 9, "2. Run in booking/", { size: 20, color: "#245590" });
const note = layout.pill(scene, right, command.bounds.bottom + 35, `holdMinutes = ${holdMinutes}`, {
  family: 3, fontSize: 18, minWidth: 232, height: 44, color: "#8351ad", backgroundColor: "#f7f0ff", textColor: "#663889",
});
const output = layout.windowFrame(scene, reservation(scene), {
  x: 0, y: 0, title: "3. Open out/scene.png", trafficLights: false, paddingX: 24, paddingY: 24, color: "#26816f", titleColor: "#146854",
});
translate(output, 0, Math.max(files.block.bounds.bottom, note.bounds.bottom) + 45);

// Route between modules only after every block is in place.
const edge = { bindings: true, from: "right", to: "left", strokeWidth: 2 };
layout.connectRouted(scene, files.ports.script, command, { ...edge, color: "#265cbd" });
layout.connectRouted(scene, files.ports.config, note, { ...edge, dashed: true, path: "orthogonal", cornerRadius: 10, color: "#8351ad" });
layout.connectRouted(scene, command, output, {
  bindings: true, from: { side: "bottom", slot: 0.94 }, to: { side: "top", slot: 0.84 },
  path: "auto", obstacles: [note], color: "#15745d", strokeWidth: 2,
});
assertNativeBindings(scene.elements, { requireBoundArrows: true });
await scene.export(process.argv[2] ?? "walkthrough");
