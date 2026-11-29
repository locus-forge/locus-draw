import { Scene, assertDiagramHealthy, assertNativeBindings, layout, nodeCard } from "@locus-forge/locus-draw";

const output = process.argv[2] ?? "draw-code.excalidraw";
const scene = new Scene({ seed: 103 });
const ink = "#203244";
const muted = "#475b6d";
const blue = "#245c96";
const columnStep = 332;
const rowY = 270;

scene.text(-7, 19, "SMS notification delivery", { size: 32, family: 2, color: ink });

function card(id, title, description, column, width, external = false) {
  const placed = nodeCard(scene, {
    id,
    title,
    rows: [{ id: `${id}-responsibility`, text: description, maxLines: 1, size: 16, minSize: 15 }],
    x: 136 + column * columnStep - width / 2,
    width,
    padding: 16,
    titleSize: 22,
    titleMinSize: 20,
    titleMaxLines: 1,
    strict: true,
    color: ink,
  });
  placed.block.translated(0, rowY - placed.bounds.centerY);
  placed.bounds = placed.block.bounds;
  placed.frame.strokeColor = external ? "#718293" : blue;
  placed.frame.backgroundColor = external ? "#f4f6f8" : "#e7f1fc";
  placed.frame.roughness = 0;
  for (const text of placed.texts) text.fontFamily = 2;
  placed.texts[1].strokeColor = muted;
  return placed;
}

const job = card("job-input", "Job Input", "Receives messages", 0, 204);
const formatter = card("message-formatter", "Message Formatter", "Prepares content", 1, 250);
const adapter = card("delivery-adapter", "Delivery Adapter", "Sends content", 2, 232);
const gateway = card("sms-gateway", "SMS Gateway", "External system", 3.1, 184, true);

const section = layout.fitPanel(scene, [job.block, formatter.block, adapter.block].flatMap((card) => card.elements), {
  title: "Notification Worker · process boundary",
  padding: 18,
  titleSize: 16,
  color: muted,
  group: false,
});
section.elements[0].strokeStyle = "dashed";
section.elements[0].roughness = 0;
section.elements[1].fontFamily = 2;

const system = layout.fitPanel(scene, section, {
  title: "Notification Service · system boundary",
  padding: 23,
  titleSize: 16,
  color: muted,
  group: false,
});
system.elements[0].roughness = 0;
system.elements[1].fontFamily = 2;

function connection(id, source, target, label, dx = 0) {
  const { arrow, points, label: text } = layout.connectRouted(scene, source.block, target.block, {
    from: "right",
    to: "left",
    path: "straight",
    color: muted,
    label,
    labelSize: 15,
    labelWidth: 75,
    labelGap: 6,
    labelOffset: { dx },
    bindings: true,
  });
  arrow.roughness = 0;
  text.fontFamily = 2;
  return { id, from: source.id, to: target.id, points, label: { id: text.id, bounds: scene.bounds([text]) } };
}

const edges = [
  connection("pass-message", job, formatter, "Message"),
  connection("pass-content", formatter, adapter, "Prepared\ncontent"),
  connection("send-to-gateway", adapter, gateway, "Sends via\nHTTPS", 10),
];
assertDiagramHealthy({ cards: [job, formatter, adapter, gateway], edges });
assertNativeBindings(scene.elements);
scene.write(output);
