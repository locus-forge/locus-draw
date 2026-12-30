import { Scene, assertDiagramHealthy, assertNativeBindings, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 103 });
const componentSize = { width: 240, height: 112 };
const centerX = 272;
function text(x, y, width, value, size, color = "#141B22") {
  return scene.text(x, y, value, { width, size, color, align: "center", family: 2 });
}

text(0, 0, 2 * centerX, "Notification Worker · C4 components", 21);
function boundary(name, role, inset, y, bottom) {
  const width = 2 * (centerX - inset);
  scene.rect(inset, y, width, bottom - y, {
    color: "#444444", dashed: true, roughness: 0, roundness: null, strokeWidth: 1.4,
    backgroundColor: "transparent",
  });
  text(inset, y + 14, width, name, 18);
  text(inset, y + 37, width, "[" + role + "]", 13);
}

function card(id, name, summary, y, external = false) {
  const { width, height } = external ? { width: 208, height: 88 } : componentSize;
  const x = centerX - width / 2;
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
  if (!external) texts.push(text(x, y + 52, width, "[Technology unconfirmed]", 13, ink));
  texts.push(text(x, y + (external ? 58 : 78), width, summary, 15, ink));
  const block = scene.group([frame, ...texts]).withBindingTarget(frame);
  return { id, block, bounds: block.bounds, texts };
}

const job = card("job-input", "Job Input", "Receives the message", 190);
const formatter = card("message-formatter", "Message Formatter", "Prepares message content", job.bounds.bottom + 72);
const adapter = card("delivery-adapter", "Delivery Adapter", "Sends prepared content", formatter.bounds.bottom + 72);
const systemBottom = adapter.bounds.bottom + 52;
boundary("Notification Service", "system", 0, 42, systemBottom);
boundary("Notification Worker", "container", 22, 114, systemBottom - 24);
const gateway = card("sms-gateway", "SMS Gateway", "Delivers text messages", systemBottom + 86, true);

function link(id, source, target, caption, start = source.bounds.bottom) {
  const { arrow, points } = layout.connectRouted(scene, source.block, target.block, {
    from: "bottom", to: "top", path: "straight", bindings: true, color: "#52647A", strokeWidth: 1.4,
  });
  arrow.roughness = 0;
  arrow.endArrowhead = "triangle";
  const y = (start + target.bounds.top) / 2 - (caption.includes("\n") ? 17 : 9);
  const label = text(centerX + 10, y, 180, caption, 14);
  return { id, from: source.id, to: target.id, points, label: { id: label.id, bounds: scene.bounds([label]) } };
}

const edges = [
  link("pass-message", job, formatter, "Passes message"),
  link("pass-content", formatter, adapter, "Passes prepared\ncontent"),
  link("send-to-gateway", adapter, gateway, "Sends prepared content\n[HTTPS]", systemBottom),
];

text(0, gateway.bounds.bottom + 20, 2 * centerX,
  "Key   ·   Dashes = ownership   ·   Blue = component   ·   Grey = external system\n" +
  "Arrow = handoff   ·   SMS = short message service   ·   HTTPS = secure web protocol", 14);
assertDiagramHealthy({ blocks: [job, formatter, adapter, gateway], edges });
assertNativeBindings(scene.elements, { requireBoundArrows: true });
scene.write(process.argv[2] ?? "draw-code.excalidraw");
