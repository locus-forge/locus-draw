import { Scene, SCENE_EPOCH, assertNativeBindings, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ style: "handwritten", seed: 703, now: SCENE_EPOCH, background: "#ffffff" });
const ink = "#0f172a";
const muted = "#475569";

scene.text(32, 22, "Nested Service Ownership", { size: 24, color: ink });
scene.text(32, 54, "Two levels of ownership containment and one cross-boundary request", { size: 13.5, color: muted });

function serviceCard(x, y, label, strokeColor, fillColor) {
  const width = 186;
  const height = 52;
  const frame = scene.rect(x, y, width, height, {
    color: strokeColor,
    backgroundColor: fillColor,
    fillStyle: "solid",
    strokeWidth: 1.5,
    roughness: 0.5,
    cornerRadius: 10,
  });
  const text = scene.text(x + 12, y + 15, label, {
    size: 16,
    color: ink,
    width: width - 24,
    align: "center",
  });
  return scene.group([frame, text]).withBindingTarget(frame);
}

const worker = serviceCard(0, 0, "Checkout worker", "#2563eb", "#ffffff");
const billing = layout.section(scene, {
  title: "Billing",
  x: 0,
  y: 0,
  padding: 20,
  titleSize: 16,
  titleColor: "#5b21b6",
  color: "#8b5cf6",
  backgroundColor: "#f3e8ff",
  fillStyle: "solid",
  strokeWidth: 1.5,
  cornerRadius: 12,
  group: false,
  children: [worker],
});

const commerce = layout.section(scene, {
  title: "Commerce",
  x: 32,
  y: 96,
  padding: 24,
  titleSize: 17,
  titleColor: "#1d4ed8",
  color: "#3b82f6",
  backgroundColor: "#eff6ff",
  fillStyle: "solid",
  strokeWidth: 1.5,
  cornerRadius: 14,
  group: false,
  children: [billing],
});

const taxService = serviceCard(0, 0, "Tax service", "#b45309", "#ffffff");
const partnerX = commerce.bounds.right + 168;
const partner = layout.section(scene, {
  title: "Partner",
  x: partnerX,
  y: billing.bounds.top,
  padding: 20,
  titleSize: 16,
  titleColor: "#92400e",
  color: "#d97706",
  backgroundColor: "#fffbeb",
  fillStyle: "solid",
  strokeWidth: 1.5,
  cornerRadius: 12,
  group: false,
  children: [taxService],
});

// Vertically center Partner so the cross-boundary arrow runs cleanly horizontal
const dy = worker.bounds.centerY - taxService.bounds.centerY;
if (Math.abs(dy) > 0.5) partner.translated(0, dy);

layout.connectRouted(scene, worker, taxService, {
  from: "right",
  to: "left",
  color: "#1e293b",
  strokeWidth: 1.75,
  bindings: true,
  label: "tax quote",
  labelSize: 14,
  labelColor: "#1e293b",
  labelOnLine: true,
});

assertNativeBindings(scene.elements);
scene.write(process.argv[2] ?? "draw-code.excalidraw");
