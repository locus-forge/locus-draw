import { Scene, assertDiagramHealthy, assertNativeBindings, layout } from "@locus-forge/locus-draw";

const output = process.argv[2] ?? "draw-code.excalidraw";
const scene = new Scene({ seed: 104 });
const ink = "#203244";
const muted = "#475b6d";
const blue = "#245c96";
const columnStep = 196;
const centerY = 130;

scene.text(26, 29, "Badge registration", { size: 32, family: 2, color: ink });

const steps = [
  { id: "visitor-arrival", label: "Visitor\narrives", width: 130, start: true },
  { id: "record-name", label: "Record\nvisitor name", width: 148 },
  { id: "allocate-badge", label: "Allocate\na badge", width: 126 },
  { id: "register-number", label: "Register\nbadge number", width: 156 },
  { id: "hand-badge", label: "Hand badge\nto visitor", width: 146, outcome: true },
].map(({ id, label, width, start, outcome }, column) => {
  const height = start ? 72 : 78;
  const left = 92 + column * columnStep - width / 2;
  const top = centerY - height / 2;
  const frame = scene[start ? "ellipse" : "rect"](left, top, width, height, {
    color: outcome ? blue : "#718293",
    strokeWidth: outcome ? 2 : 1,
  });
  frame.id = id;
  frame.roughness = 0;
  frame.backgroundColor = outcome ? "#e7f1fc" : "#f4f6f8";
  const text = scene.text(left + 10, centerY - 24, label, {
    size: 20,
    width: width - 20,
    family: 2,
    color: ink,
    align: "center",
  });
  const block = scene.group([frame, text]).withBindingTarget(frame);
  return { id, block, bounds: block.bounds, texts: [text] };
});

const edges = steps.slice(1).map((step, index) => {
  const previous = steps[index];
  const { arrow, points } = layout.connectRouted(scene, previous.block, step.block, {
    from: "right",
    to: "left",
    path: "straight",
    color: muted,
    bindings: true,
  });
  arrow.roughness = 0;
  return { id: `${previous.id}-to-${step.id}`, from: previous.id, to: step.id, points };
});
assertDiagramHealthy({ blocks: steps, edges });
assertNativeBindings(scene.elements);
scene.write(output);
