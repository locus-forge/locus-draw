import { Scene, assertDiagramHealthy, assertNativeBindings, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 609, now: 0, background: "#ffffff" });
const ink = "#20384d";
const line = "#52687c";
const laneWidth = 246;
const column = index => 18 + laneWidth * (index + 0.5);

function text(x, y, value, width, size, color = ink) {
  return scene.text(x, y, value, { width, size, color, family: 2, align: "center" });
}

scene.text(18, 16, "Expense approval", { size: 32, family: 2, color: ink });
for (const [index, owner] of ["Employee", "Manager", "Finance"].entries()) {
  const left = column(index) - laneWidth / 2;
  const lane = scene.rect(left, 72, laneWidth, 422, { color: "#b5c5d1", strokeWidth: 1, roundness: null });
  lane.roughness = 0;
  lane.backgroundColor = index === 1 ? "#f1f5f8" : "#f8fafb";
  text(left, 85, owner, laneWidth, 20);
  scene.line([[left, 119], [left + laneWidth, 119]], { color: "#b5c5d1", strokeWidth: 1 }).roughness = 0;
}

function activity(id, title, owner, centerY, { decision = false, ending = false } = {}) {
  const width = decision ? 176 : 210;
  const height = decision ? 86 : ending ? 68 : 52;
  const left = column(owner) - width / 2;
  const top = centerY - height / 2;
  const frame = scene[decision ? "diamond" : "rect"](left, top, width, height, {
    color: decision ? "#97652e" : line, strokeWidth: 1.6,
  });
  frame.id = id;
  frame.roughness = 0;
  frame.backgroundColor = decision ? "#fff1d6" : "#ffffff";
  const texts = [text(left, centerY - (ending ? 23 : 11), title, width, 18)];
  if (ending) texts.push(text(left, centerY + 4, "Case ends", width, 14, line));
  const block = scene.group([frame, ...texts]).withBindingTarget(frame);
  return { id, block, bounds: block.bounds, texts };
}

const submit = activity("submit", "Submit claim", 0, 161);
const review = activity("review", "Review claim", 1, 226);
const decision = activity("outcome", "Review outcome?", 1, 328, { decision: true });
const declined = activity("receive-decision", "Receive decision", 0, 438, { ending: true });
const approved = activity("record", "Record reimbursement", 2, 438);

function connect(source, target, from, to, guard) {
  const { arrow, points } = layout.connectRouted(scene, source.block, target.block, {
    from, to, path: "straight", color: line, bindings: true,
  });
  arrow.roughness = 0;
  const edge = { id: arrow.id, from: source.id, to: target.id, points };
  if (guard) {
    const midX = (points[0][0] + points.at(-1)[0]) / 2;
    const midY = (points[0][1] + points.at(-1)[1]) / 2;
    const label = text(midX - 46, midY - 41, guard, 92, 16);
    edge.label = { id: label.id, bounds: scene.bounds([label]) };
  }
  return edge;
}

const edges = [
  connect(submit, review, "bottom", "left"),
  connect(review, decision, "bottom", "top"),
  connect(decision, declined, "left", "top", "Declined"),
  connect(decision, approved, "right", "top", "Approved"),
];
assertDiagramHealthy({ blocks: [submit, review, decision, declined, approved], edges });
assertNativeBindings(scene.elements);
scene.write(process.argv[2] ?? "draw-code.excalidraw");
