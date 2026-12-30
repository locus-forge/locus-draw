import { Scene, assertDiagramHealthy, assertNativeBindings, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 102 });
const line = { color: "#52647A", strokeWidth: 1.4, roughness: 0 };
function text(x, y, width, value, size, color = "#141B22") {
  return scene.text(x, y, value, { width, size, color, align: "center", family: 2 });
}

text(0, 0, 1032, "Library Loans · C4 containers", 21);
scene.rect(0, 42, 1032, 228, {
  color: "#444444", dashed: true, roughness: 0, roundness: null, strokeWidth: 1.4,
});
text(0, 60, 1032, "Library Loans", 18);
text(0, 83, 1032, "[system]", 13);

const blue = { color: "#3C7FC0", backgroundColor: "#2D6BA2", roughness: 0, strokeWidth: 1, roundness: null };
function cylinder(x, y, width, height) {
  const arc = (cy, sign) => Array.from({ length: 33 }, (_, i) => {
    const angle = Math.PI * i / 32;
    return [x + width * (1 - Math.cos(angle)) / 2, cy + sign * 10 * Math.sin(angle)];
  });
  const top = arc(y + 10, -1);
  const bottom = arc(y + height - 10, 1).reverse();
  const body = scene.line([...top, ...bottom, top[0]], blue);
  const rim = scene.line(arc(y + 10, 1), { ...blue, color: "#B3D7F4", backgroundColor: "transparent" });
  return [body, rim];
}

function container(id, name, tech, summary, x, width, store = false) {
  const height = store || summary.includes("\n") ? 132 : 114;
  const y = 177 - height / 2;
  const hidden = { color: "transparent", backgroundColor: "transparent", roughness: 0 };
  const frame = scene.rect(x, y, width, height, store ? hidden : blue);
  frame.id = id;
  const artwork = store ? cylinder(x, y, width, height) : [];
  const top = y + (store ? 26 : 12);
  const texts = [
    text(x, top, width, "«container»", 13, "#FFFFFF"),
    text(x, top + 17, width, name, 18, "#FFFFFF"),
    text(x, top + 39, width, "[" + tech + "]", 13, "#FFFFFF"),
    text(x, top + 67, width, summary, 15, "#FFFFFF"),
  ];
  const block = scene.group([frame, ...artwork, ...texts]).withBindingTarget(frame);
  return { id, block, bounds: block.bounds, texts };
}

const web = container("reader-web", "Reader Web", "React", "Provides the loan request\ninterface", 20, 224);
const api = container("loan-api", "Loan API", "Node.js", "Handles loan requests", 430, 198);
const store = container("loan-store", "Loan Store", "PostgreSQL", "Persists loan records", 816, 196, true);
const blocks = [web, api, store];

function link(id, source, target, caption, offset = 0) {
  const { arrow, points } = layout.connectRouted(scene, source.block, target.block, {
    from: "right", to: "left", path: "straight", bindings: true, color: line.color, strokeWidth: line.strokeWidth,
  });
  arrow.roughness = 0;
  arrow.endArrowhead = "triangle";
  const x = source.bounds.right + offset;
  const width = target.bounds.left - x;
  const y = source.bounds.centerY - (caption.includes("\n") ? 39 : 23);
  const label = text(x + 14, y, width - 28, caption, 14);
  return { id, from: source.id, to: target.id, points, label: { id: label.id, bounds: scene.bounds([label]) } };
}

const edges = [
  link("request-loan", web, api, "Requests a loan\n[HTTPS]"),
  link("record-loan", api, store, "Records the loan\n[SQL]"),
];

text(0, 288, 1032, "Key   ·   Dashes = system boundary   ·   Blue box = application   ·   Cylinder = data store   ·   Arrow = request or write", 14);
text(0, 310, 1032, "API = application programming interface   ·   HTTPS = secure web protocol   ·   SQL = database query language", 14);
assertDiagramHealthy({ blocks, edges });
assertNativeBindings(scene.elements, { requireBoundArrows: true });
scene.write(process.argv[2] ?? "draw-code.excalidraw");
