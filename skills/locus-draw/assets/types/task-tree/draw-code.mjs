import { Scene, assertDiagramHealthy, assertNativeBindings, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 607, now: 0, background: "#ffffff" });
const ink = "#1e293b";
const membership = "#64748b";
const prerequisite = "#1d4ed8";
const horizontalStep = 205;
const verticalStep = 106;
const cards = new Map();
const edges = [];

scene.text(24, 24, "Quarterly release", { color: ink, size: 30 });

function task(id, title, column, row, width) {
  const height = 50;
  const x = 100 + column * horizontalStep - width / 2;
  const y = 108 + row * verticalStep - height / 2;
  const frame = scene.rect(x, y, width, height, { color: membership, strokeWidth: 2 });
  frame.backgroundColor = row === 2 ? "#ffffff" : "#f1f5f9";
  frame.roughness = 0;
  const text = scene.text(x + 8, y + 14, title, {
    color: ink, size: 18, align: "center", width: width - 16,
  });
  const block = scene.group([frame, text]).withBindingTarget(frame);
  cards.set(id, { id, block, bounds: block.bounds, texts: [text], padding: 6 });
}

task("release", "Release", 2, 0, 108);
task("readiness", "Readiness", 0.5, 1, 126);
task("rollout", "Rollout", 3.5, 1, 116);
task("check-migration", "Check migration", 0, 2, 159);
task("review-rollback", "Review rollback", 1, 2, 159);
task("publish-bundle", "Publish bundle", 3, 2, 154);
task("notify-users", "Notify users", 4, 2, 126);

const branches = {
  release: ["readiness", "rollout"],
  readiness: ["check-migration", "review-rollback"],
  rollout: ["publish-bundle", "notify-users"],
};

for (const [parent, children] of Object.entries(branches)) {
  for (const child of children) {
    const { points, arrow } = layout.connectRouted(scene, cards.get(parent).block, cards.get(child).block, {
      from: "bottom", to: "top", path: "orthogonal", color: membership, strokeWidth: 1, bindings: true,
    });
    arrow.endArrowhead = null;
    arrow.roughness = 0;
    edges.push({ id: `${parent}-${child}`, from: parent, to: child, points });
  }
}

const { arrow, label, points } = layout.connectRouted(
  scene, cards.get("review-rollback").block, cards.get("publish-bundle").block,
  {
    from: "right", to: "left", path: "straight", bindings: true, dashed: true,
    color: prerequisite, strokeWidth: 2, label: "Must finish before", labelSize: 15,
    labelWidth: 156, labelOnLine: true,
  },
);
arrow.roughness = 0;
edges.push({
  id: "rollback-before-publish", from: "review-rollback", to: "publish-bundle", points,
  label: { id: "prerequisite-label", bounds: scene.bounds([label]) },
});

assertDiagramHealthy({ blocks: [...cards.values()], edges });
assertNativeBindings(scene.elements);
scene.write(process.argv[2] ?? "draw-code.excalidraw");
