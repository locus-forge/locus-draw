import { SCENE_EPOCH, Scene } from "@locus-forge/locus-draw";

const output = process.argv[2];
if (!output) throw new Error("Usage: node fragment.mjs <new-output-directory>");

const scene = new Scene({ style: "handwritten", seed: 42, now: SCENE_EPOCH });
for (const [name, x] of [["Client", 0], ["API", 116]]) {
  const box = scene.rect(x, 0, 68, 32, { color: "#37557a", backgroundColor: "#e5f1ff", roughness: 0 });
  const label = scene.text(x, 7, name, { width: 68, align: "center", size: 15, color: "#183456" });
  const line = scene.line([[x + 34, 32], [x + 34, 96]], { dashed: true, strokeWidth: 1, roughness: 0 });
  scene.group([box, label, line]);
}
scene.text(34, 47, "Request", { width: 116, align: "center", size: 14 });
scene.arrow([[34, 70], [150, 70]], { roughness: 0 });

// Outline the labels so the fragment also works in HTML and static exports.
await scene.export(output, { renderer: "resvg", svg: true });
