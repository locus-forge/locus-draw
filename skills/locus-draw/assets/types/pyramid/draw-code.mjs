import { Scene } from "@locus-forge/locus-draw";

const ranks = [
  { name: "Recovery", width: 108 },
  { name: "Containment", width: 153 },
  { name: "Detection", width: 207 },
  { name: "Prevention", width: 288 },
];
const stages = [
  { name: "Opened", users: 100 },
  { name: "Started", users: 70 },
  { name: "Verified", users: 45 },
  { name: "Activated", users: 25 },
];

const args = process.argv.slice(2);
const funnel = args.includes("--funnel");
const output = args.find(arg => arg !== "--funnel") ?? (funnel ? "funnel.excalidraw" : "draw-code.excalidraw");
const scene = new Scene({ seed: 23, now: 0 });
const center = 170;
const firstY = 80;
const height = 45;
const ink = "#20384d";
const stroke = { color: "#65778b", strokeWidth: 1, roundness: null };

function tier(id, y, topWidth, bottomWidth, fill) {
  const topLeft = [center - topWidth / 2, y];
  const polygon = scene.line([
    topLeft, [center + topWidth / 2, y],
    [center + bottomWidth / 2, y + height], [center - bottomWidth / 2, y + height],
    topLeft,
  ], stroke);
  Object.assign(polygon, { id, roughness: 0, backgroundColor: fill });
}

function caption(id, x, y, label, size, centered = false) {
  const text = scene.text(x, y, label, { size, family: 2, color: ink, align: centered ? "center" : "left" });
  text.id = id;
  if (centered) text.x -= text.width / 2;
}

if (funnel) {
  for (const [index, { name, users }] of stages.entries()) {
    if (!Number.isSafeInteger(users) || users <= 0 || (index > 0 && users > stages[index - 1].users)) {
      throw new Error(`Expected positive, non-increasing whole user counts at ${name}.`);
    }
  }
  const width = users => 200 * (users / stages[0].users);
  caption("title", center, 4, "Activation funnel", 28, true);
  caption("note", center, 44, "Stage-line width is proportional to users", 15, true);
  for (const [index, { name, users }] of stages.entries()) {
    const y = firstY + index * height;
    const topWidth = width(stages[index - 1]?.users ?? users);
    const bottomWidth = width(users);
    tier(`tier-${index}`, y, topWidth, bottomWidth, index === stages.length - 1 ? "#c1d7eb" : "#e8f0f7");
    const leaderY = y + height;
    scene.line([[center + bottomWidth / 2, leaderY], [300, leaderY]], stroke).roughness = 0;
    caption(`label-${index}`, 310, leaderY - 10, `${name} · ${users}`, 16);
  }
} else {
  caption("title", center, 4, "Reliability priorities", 28, true);
  caption("note", center, 44, "Tier width represents rank", 15, true);
  for (const [index, { name, width }] of ranks.entries()) {
    const y = firstY + index * (height + 10);
    tier(`tier-${index}`, y, width * 2 / 3, width, index === 0 ? "#d8e7f5" : "#e6edf4");
    caption(`label-${index}`, center, y + 13, name, 16, true);
  }
}

scene.write(output);
