import { SCENE_EPOCH, Scene } from "@locus-forge/locus-draw";

const [fragment, output] = process.argv.slice(2);
if (!fragment || !output) throw new Error("Usage: node reuse.mjs <fragment.svg> <new-output-directory>");

const scene = new Scene({ style: "handwritten", now: SCENE_EPOCH });
scene.text(0, 0, "Request flow reused in two places", { size: 22 });
scene.text(0, 44, "Frontend", { size: 17 });
scene.text(242, 44, "Mobile", { size: 17 });

// The fragment's viewBox is 134 by 86. Keep that ratio at 1.5×.
scene.embedSvg(fragment, 0, 76, 201, 129);
scene.embedSvg(fragment, 242, 76, 201, 129);

await scene.export(output, { svg: true });
