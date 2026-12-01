import { Scene, SCENE_EPOCH, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ now: SCENE_EPOCH });
const ink = "#203244";
const connector = "#226d63";

function card(x, y, name) {
  const frame = scene.rect(x, y, 142, 50, { color: "#5b7891" });
  frame.backgroundColor = "#e8f2fb";
  frame.roughness = 0;
  const label = scene.text(x + 14, y + 13, name, { color: ink, size: 19 });
  return scene.group([frame, label]);
}

function row(y, name, options = {}) {
  scene.text(0, y, name, { color: ink, size: 20 });
  const source = card(0, y + 35, "Request");
  const target = card(478, y + 87, "Worker");
  layout.connectRouted(scene, source, target, {
    from: "right", to: "left", color: connector, ...options,
  }).arrow.roughness = 0;
}

row(0, "Direct diagonal", { path: "straight" });
row(160, "Shallow curve", {});
row(320, "Rounded orthogonal route", { path: "orthogonal" });

await scene.export(process.argv[2] ?? "out/offset-routing");
