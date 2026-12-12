import { Scene, assertDiagramHealthy, assertNativeBindings, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 103 });
const line = { color: "#52647A", strokeWidth: 1.4, roughness: 0 };
function text(x, y, width, value, size, color = "#141B22") {
  return scene.text(x, y, value, { width, size, color, align: "center", family: 2 });
}

text(0, 0, 1506, "SMS notification delivery", 18);
function boundary(name, role, x, y, width, height) {
  scene.rect(x, y, width, height, {
    color: "#444444", dashed: true, roughness: 0, roundness: null, strokeWidth: 1.4,
    backgroundColor: "transparent",
  });
  text(x, y + 18, width, name, 18);
  text(x, y + 41, width, "[" + role + "]", 13);
}
boundary("Notification Service", "system", 0, 42, 1120, 300);
boundary("Notification Worker", "container", 26, 126, 1068, 190);

function component(id, name, summary, x, width) {
  const external = !summary;
  const height = external ? 62 : 96;
  const y = 248 - height / 2;
  const frame = scene.rect(x, y, width, height, {
    color: external ? "#8A8A8A" : "#78A8D8", backgroundColor: external ? "#576B7D" : "#85BBF0",
    roughness: 0, strokeWidth: 1, roundness: null,
  });
  frame.id = id;
  const ink = external ? "#FFFFFF" : "#111111";
  const texts = [
    text(x, y + 10, width, external ? "«external_system»" : "«component»", 13, ink),
    text(x, y + 28, width, name, 18, ink),
  ];
  if (summary) texts.push(text(x, y + 63, width, summary, 15, ink));
  const block = scene.group([frame, ...texts]).withBindingTarget(frame);
  return { id, block, bounds: block.bounds, texts };
}

const job = component("job-input", "Job Input", "Receives the message", 46, 192);
const formatter = component("message-formatter", "Message Formatter", "Prepares message content", 420, 224);
const adapter = component("delivery-adapter", "Delivery Adapter", "Sends prepared content", 862, 212);
const gateway = component("sms-gateway", "SMS Gateway", null, 1348, 158);
const blocks = [job, formatter, adapter, gateway];

function link(id, source, target, caption, offset = 0) {
  const { arrow, points } = layout.connectRouted(scene, source.block, target.block, {
    from: "right", to: "left", path: "straight", bindings: true, color: line.color, strokeWidth: line.strokeWidth,
  });
  arrow.roughness = 0;
  arrow.endArrowhead = "triangle";
  const x = source.bounds.right + offset;
  const width = target.bounds.left - x;
  const y = source.bounds.centerY - (caption.includes("\n") ? 39 : 23);
  const label = text(x + 14, y, width - 28, caption, 13);
  return { id, from: source.id, to: target.id, points, label: { id: label.id, bounds: scene.bounds([label]) } };
}

const edges = [
  link("pass-message", job, formatter, "Passes message"),
  link("pass-content", formatter, adapter, "Passes prepared content"),
  link("send-to-gateway", adapter, gateway, "Sends prepared content\n[HTTPS]", 48),
];

assertDiagramHealthy({ blocks, edges });
assertNativeBindings(scene.elements);
scene.write(process.argv[2] ?? "draw-code.excalidraw");
