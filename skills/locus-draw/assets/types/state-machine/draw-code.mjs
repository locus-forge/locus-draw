import { Scene, assertNativeBindings, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 611, now: 0, background: "#ffffff" });
const ink = "#243247";
const stateY = 120;
scene.text(24, 24, "Review lifecycle", { color: ink, family: 2, size: 28 });

function marker(x, final = false) {
  const circle = scene.ellipse(x - 10, stateY - 10, 20, 20, { color: ink, strokeWidth: 2 });
  circle.backgroundColor = final ? "#ffffff" : ink;
  if (!final) return scene.group([circle]).withBindingTarget(circle);
  const center = scene.ellipse(x - 5, stateY - 5, 10, 10, { color: ink });
  center.backgroundColor = ink;
  return scene.group([circle, center]).withBindingTarget(circle);
}

function state(id, label, x, fill) {
  const frame = scene.rect(x, stateY - 24, 126, 48, { color: ink, strokeWidth: 2 });
  frame.id = id;
  frame.backgroundColor = fill;
  const text = scene.text(x + 8, stateY - 12, label, { color: ink, family: 2, align: "center", width: 110, size: 18 });
  return scene.group([frame, text]).withBindingTarget(frame);
}

const start = marker(34);
const draft = state("draft", "Draft", 88, "#f1f5f9");
const review = state("in-review", "In review", 340, "#eff6ff");
const published = state("published", "Published", 660, "#ecfdf5");
const end = marker(834, true);
const direct = { from: "right", to: "left", path: "straight" };

for (const [from, to] of [[start, draft], [draft, review], [review, published], [published, end]]) {
  layout.connect(scene, from, to, { ...direct, bindings: true, color: ink }).roughness = 0;
}
layout.connectRouted(scene, review, draft, {
  from: "bottom", to: "bottom", path: "outer", outerSide: "bottom", outerGap: 44,
  bindings: true, color: ink,
}).arrow.roughness = 0;

scene.text(222, 94, "Submit", { color: ink, family: 2, align: "center", width: 110, size: 15 });
scene.text(472, 94, "Approve [checks passed]", { color: ink, family: 2, align: "center", width: 182, size: 15 });
scene.text(198, 192, "Request changes", { color: ink, family: 2, align: "center", width: 158, size: 15 });
assertNativeBindings(scene.elements);
scene.write(process.argv[2] ?? "draw-code.excalidraw");
