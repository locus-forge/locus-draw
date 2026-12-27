// Purpose: Show where a delivery receipt is recorded.
// Output format: Editable scene and PNG
// Composition: Top-down delivery path with a retry branch and a return
// Authored with: Locus Draw 0.9.11
import { Scene, assertNativeBindings, layout, nodeCard } from "@locus-forge/locus-draw";

const scene = new Scene({ style: "handwritten", seed: 42, now: 1 });
const main = { align: "center", titleSize: 21, color: "#214e89", backgroundColor: "#e8f2ff" };
const schedule = nodeCard(scene, {
  ...main, id: "schedule", title: "Scheduler", x: 168, y: 20, width: 186,
});
const dispatcher = nodeCard(scene, {
  ...main, id: "dispatcher", title: "Dispatcher", width: 226,
  x: schedule.bounds.centerX - 113, y: schedule.bounds.bottom + 80,
  bullets: ["Sends jobs", "Handles receipts"], bulletSize: 16,
});
const gateway = nodeCard(scene, {
  ...main, id: "gateway", title: "Gateway", width: 166,
  x: dispatcher.bounds.centerX - 83, y: dispatcher.bounds.bottom + 105,
});
const retry = nodeCard(scene, {
  ...main, id: "retry", title: "Retry worker", color: "#844708", backgroundColor: "#fff3de",
  x: dispatcher.bounds.right + 168, y: dispatcher.bounds.top - 34, width: 184,
});
const ledger = nodeCard(scene, {
  ...main, id: "ledger", title: "Job ledger", color: "#195848", backgroundColor: "#e6f6ef",
  x: dispatcher.bounds.right + 155, y: dispatcher.bounds.bottom + 24, width: 160,
});

const link = { bindings: true, labelSize: 16, color: "#284866", strokeWidth: 2 };
layout.connectRouted(scene, schedule.block, dispatcher.block, {
  ...link, from: "bottom", to: "top", label: "Queues job", labelWidth: 108,
});
layout.connectRouted(scene, retry.block, dispatcher.block, {
  ...link, from: "left", to: { side: "right", slot: 0.2 }, label: "Retries job", labelWidth: 104,
});
layout.connectRouted(scene, dispatcher.block, gateway.block, {
  ...link, from: "bottom", to: "top", label: "Sends job", labelWidth: 104,
});
layout.connectRouted(scene, gateway.block, dispatcher.block, {
  ...link, from: "left", to: "left", outerGap: 122, label: "Receipt", labelWidth: 80,
});
layout.connectRouted(scene, dispatcher.block, ledger.block, {
  ...link, from: { side: "right", slot: 0.8 }, to: "left", label: "Logs receipt", labelWidth: 118,
});

assertNativeBindings(scene.elements, { requireBoundArrows: true });
await scene.export(process.argv[2] ?? "out/delivery-receipt");
