import { Scene, assertDiagramHealthy, assertNativeBindings, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 606, now: 0, background: "#ffffff" });
const ink = "#1e293b";
const muted = "#475569";
const storage = "#1e40af";
const event = "#0f766e";
const horizontalStep = 338;
const verticalStep = 144;
const cards = new Map();
const edges = [];

scene.text(24, 24, "Air monitoring", { color: ink, size: 30 });

function card(id, title, column, row, width, { detail, color = muted, fill = "#f8fafc" } = {}) {
  const height = 66;
  const x = 92 + column * horizontalStep - width / 2;
  const y = 130 + row * verticalStep - height / 2;
  const frame = scene.rect(x, y, width, height, { color, strokeWidth: 2 });
  frame.backgroundColor = fill;
  frame.roughness = 0;
  const titleText = scene.text(x + 8, y + (detail ? 11 : 22), title, {
    color: ink, size: 18, align: "center", width: width - 16,
  });
  const texts = [titleText];
  if (detail) {
    texts.push(scene.text(x + 8, y + 37, detail, {
      color, size: 13, align: "center", width: width - 16,
    }));
  }
  const block = scene.group([frame, ...texts]).withBindingTarget(frame);
  cards.set(id, { id, block, bounds: block.bounds, texts, padding: 6 });
}

card("sensor-hub", "Sensor Hub", 0, 0, 138);
card("normalizer", "Normalizer", 1, 0, 168, { detail: "Calibrates samples" });
card("reading-store", "Reading Store", 2, 0, 164, {
  detail: "Persistent storage", color: storage, fill: "#eff6ff",
});
card("dashboard", "Dashboard", 3, 0, 142);
card("alert-service", "Alert Service", 1.5, 1, 150, { color: event, fill: "#f0fdfa" });

function transfer(id, from, to, label, options) {
  const { arrow, label: text, points } = layout.connectRouted(scene, cards.get(from).block, cards.get(to).block, {
    bindings: true,
    strokeWidth: 2,
    label,
    labelSize: 15,
    labelOnLine: true,
    labelOffset: { dy: -6 },
    ...options,
  });
  arrow.roughness = 0;
  edges.push({ id, from, to, points, label: { id: `${id}-label`, bounds: scene.bounds([text]) } });
}

transfer("raw-samples", "sensor-hub", "normalizer", "Raw samples", {
  from: "right", to: "left", path: "straight", color: muted, labelWidth: 110,
});
transfer("calibrated-readings", "normalizer", "reading-store", "Calibrated readings", {
  from: "right", to: "left", path: "straight", color: muted, labelWidth: 150,
});
transfer("stored-readings", "reading-store", "dashboard", "Dashboard reads\nstored readings", {
  from: "right", to: "left", path: "straight", color: muted, labelWidth: 124,
});
transfer("threshold-events", "normalizer", "alert-service", "Threshold events", {
  from: "bottom", to: "top", path: "orthogonal", color: event, labelWidth: 146,
});

assertDiagramHealthy({ blocks: [...cards.values()], edges });
assertNativeBindings(scene.elements);
scene.write(process.argv[2] ?? "draw-code.excalidraw");
