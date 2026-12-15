// Purpose: Trace one request from a user's prompt to an editable diagram.
// Output: Interactive Locus Map overview and PNG.
// Composition: Five lifelines with ordered calls and replies, plus an independent JS route.
// Authoring version: Locus Draw 0.9.3 with Locus Map 0.6.4.
import { readFileSync } from "node:fs";
import { Scene } from "@locus-forge/locus-draw";
import { layoutSequence } from "@locus-forge/locus-draw/graph-layout";

const data = JSON.parse(readFileSync(new URL("./overview.data.json", import.meta.url), "utf8"));
const { title, question, prompt, actors, messages, source, files, conversion, alternative } = data;
const scene = new Scene({ style: "default", seed: 7, now: 0 });
const ink = "#183553", blue = "#15589b", muted = "#466078";
const text = (x, y, value, width, size, color = ink, align = "center") =>
  scene.text(x, y, value, { width, size, family: 2, color, align, lineHeight: 1.2 });
const box = (x, y, width, height, fill = "#f5f9fd", border = "#b4cadf") =>
  scene.rect(x, y, width, height, { backgroundColor: fill, color: border, strokeWidth: 1.5, roughness: 0, cornerRadius: 9 });
const layout = layoutSequence({
  participants: actors.map(({ id }) => ({ id, width: 248, height: 84 })),
  messages, wrapLabels: false, labelFontSize: 20,
});
const left = layout.boxes.get("user").x;
const width = layout.boxes.get("browser").x + layout.boxes.get("browser").width - left;
const center = id => layout.lifelines.get(id).x + layout.lifelines.get(id).width / 2;

// Allow extra space after messages that lead to a local action on a lifeline.
const row = new Map();
let cursor = layout.lifelines.get("user").y + 51;
const spacing = new Map([["prompt", 165], ["paths", 165], ["svg", 94]]);
for (const { id } of messages) {
  row.set(id, cursor);
  cursor += spacing.get(id) ?? 65;
}
const bottom = row.get("deliver") + 43;

text(left, -40, title, width, 35, ink, "left");
text(left, 16, prompt, width, 23, muted, "left");
const nodes = actors.map(({ role, ...actor }) => {
  const { x, y, width, height } = layout.boxes.get(actor.id);
  const last = messages.findLast(m => m.from === actor.id || m.to === actor.id);
  const axis = center(actor.id);
  const lifeline = scene.line([[axis, y + height], [axis, row.get(last.id) + 26]],
    { color: "#91a9c1", dashed: true, strokeWidth: 1.4, roughness: 0 });
  const header = box(x, y, width, height, "#e8f1fb", "#82a8ce");
  const elements = [header, text(x, y + 12, actor.label, width, 23), text(x, y + 47, role, width, 17, muted), lifeline];
  scene.group(elements);
  // A message belongs at its own time on the participant's lifeline.
  return { ...actor, elements, anchorId: lifeline.id };
});

const relations = messages.map(({ reply, ...message }) => {
  const { x, points } = layout.edgeGeometry.get(message.id);
  const y = row.get(message.id);
  const end = x + points.at(-1)[0];
  const color = reply ? "#23715d" : blue;
  const arrow = scene.arrow([[x, y], [end, y]], { color, strokeWidth: 2, dashed: !!reply, roughness: 0, endArrowhead: "triangle" });
  const caption = text(Math.min(x, end), y - 12, message.label, Math.abs(end - x), 20, color);
  return { ...message, elements: [arrow, caption] };
});

function annotate({ content, ...item }, elements) {
  scene.group(elements);
  nodes.push({ ...item, elements });
}
function agentNote(item, y) {
  const x = center("agent") - 235;
  annotate(item, [
    box(x, y, 470, 110),
    text(x + 20, y + 13, item.label, 430, 20, ink, "left"),
    text(x + 20, y + 46, item.content, 430, 18, muted, "left"),
  ]);
}

agentNote(source, row.get("prompt") + 27);
// The script is a choice at intake, outside the sequence of CLI calls.
const altX = center("cli") + 25;
const altY = row.get("prompt") + 27;
const altWidth = left + width - altX;
annotate(alternative, [
  box(altX, altY, altWidth, 110, "#faf6ef", "#d5bca5"),
  text(altX + 20, altY + 13, alternative.label, altWidth - 40, 20, "#805017", "left"),
  text(altX + 20, altY + 46, alternative.content, altWidth - 40, 18, muted, "left"),
]);
agentNote(files, row.get("paths") + 27);
const x = center("cli") - 243;
annotate(conversion, [
  box(x, row.get("svg") + 21, 486, 49),
  text(x, row.get("svg") + 33, conversion.label, 486, 19),
]);
text(left, bottom + 8, data.footer, width, 15, muted, "left");
export default { id: "overview", title, question, profile: "draw-scene-v1", scene, nodes, relations };
