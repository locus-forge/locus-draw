// Purpose: Follow one prompt through calls, internal actions and replies.
// Output: An interactive Locus Map sequence and its PNG.
// Composition: Five lifelines. Only messages advance the sequence number.
// Authoring version: Locus Draw 0.9.3 with Locus Map 0.6.5.
import { readFileSync } from "node:fs";
import { Scene } from "@locus-forge/locus-draw";
import { layoutSequence } from "@locus-forge/locus-draw/graph-layout";

const data = JSON.parse(readFileSync(new URL("./overview.data.json", import.meta.url), "utf8"));
const { title, question, prompt, actors, messages, notes } = data;
const scene = new Scene({ style: "default", seed: 7, now: 0 });
const ink = "#183553", blue = "#15589b", muted = "#466078";
const text = (x, y, value, width, size, color = ink, align = "left") =>
  scene.text(x, y, value, { width, size, family: 2, color, align, lineHeight: 1.2 });
const layout = layoutSequence({
  participants: actors.map(({ id }) => ({ id, width: 248, height: 84 })),
  messages, wrapLabels: false, labelFontSize: 20,
});
const left = layout.boxes.get("user").x;
const width = layout.boxes.get("browser").x + layout.boxes.get("browser").width - left;
const center = id => layout.lifelines.get(id).x + layout.lifelines.get(id).width / 2;

// Preserve every bend. The last point of a self-message is lower on the same lifeline.
let cursor = layout.lifelines.get("user").y + 57;
const paths = new Map(), ends = new Map();
for (const { id, from, to } of messages) {
  const { x, points } = layout.edgeGeometry.get(id);
  const path = points.map(([dx, dy]) => [x + dx, cursor + dy]);
  paths.set(id, path);
  ends.set(from, path[0][1]);
  ends.set(to, path.at(-1)[1]);
  cursor = path.at(-1)[1] + 63;
}

text(left, -40, title, width, 35);
text(left, 16, prompt, width, 23, muted);
const nodes = actors.map(({ role, ...actor }) => {
  const { x, y, width, height } = layout.boxes.get(actor.id);
  const axis = center(actor.id);
  const lifeline = scene.line([[axis, y + height], [axis, ends.get(actor.id) + 26]],
    { color: "#91a9c1", dashed: true, strokeWidth: 1.4, roughness: 0 });
  const header = scene.rect(x, y, width, height, {
    backgroundColor: "#e8f1fb", color: "#82a8ce", strokeWidth: 1.5, roughness: 0, cornerRadius: 9,
  });
  const elements = [header, text(x, y + 12, actor.label, width, 23, ink, "center"),
    text(x, y + 47, role, width, 17, muted, "center"), lifeline];
  scene.group(elements);
  return { ...actor, elements, anchorId: lifeline.id };
});

const relations = messages.map(({ reply, ...message }, index) => {
  const path = paths.get(message.id);
  const [start, y] = path[0], [end] = path.at(-1);
  const color = reply ? "#23715d" : blue;
  const arrow = scene.arrow(path, {
    color, strokeWidth: 2, dashed: !!reply, roughness: 0, roundness: null, endArrowhead: "triangle",
  });
  const x = Math.min(start, end) + 9;
  const number = text(x, y - 29, String(index + 1), 25, 20, color, "right");
  const caption = text(x + 34, y - 29, message.label, undefined, 20);
  const elements = [arrow, number, caption];
  scene.group(elements);
  return { ...message, label: `${index + 1}. ${message.label}`, elements, anchorId: arrow.id };
});

// A note belongs to a message. Its leader has no arrowhead and consumes no turn.
for (const { message, content, ...note } of notes) {
  const path = paths.get(message);
  if (!path) throw new Error(`Unknown message for note ${note.id}: ${message}`);
  const row = path[0][1], tip = Math.max(...path.map(([x]) => x));
  const x = Math.max(center("cli"), tip) + 38, y = row - 43, w = 482, h = 91, fold = 17;
  const style = { color: "#be9550", strokeWidth: 1.4, roughness: 0 };
  const paper = scene.line([[x, y], [x + w - fold, y], [x + w, y + fold],
    [x + w, y + h], [x, y + h], [x, y]],
    { ...style, backgroundColor: "#fff8e5", fillStyle: "solid" });
  const elements = [
    paper,
    scene.line([[x + w - fold, y], [x + w - fold, y + fold], [x + w, y + fold]], style),
    scene.line([[tip + 5, row], [x, row]], { ...style, strokeStyle: "dotted" }),
    text(x + 18, y + 10, note.label, w - 45, 20, "#805017"),
    text(x + 18, y + 39, content, w - 32, 18, muted),
  ];
  scene.group(elements);
  const owner = relations.find(edge => edge.id === message);
  nodes.push({ ...note, kind: "note", details: `Step ${owner.label}. ${note.details}`, elements, anchorId: paper.id });
}
text(left, cursor - 10, data.footer, width, 15, muted);
export default { id: "overview", title, question, profile: "draw-scene-v1", scene, nodes, relations };
