import { Scene, assertDiagramHealthy, assertNativeBindings, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 101 });
const line = { color: "#52647A", strokeWidth: 1.4, roughness: 0 };
function text(x, y, width, value, size, color = "#141B22") {
  return scene.text(x, y, value, { width, size, color, align: "center", family: 2 });
}

text(0, 0, 1080, "Permit Portal · C4 system context", 21);

function personSilhouette(centerX, topY) {
  const head = scene.ellipse(centerX - 7, topY, 14, 14, { color: "#FFFFFF", strokeWidth: 1.4 });
  head.backgroundColor = "#FFFFFF";
  head.roughness = 0;
  const shoulders = scene.line([
    [centerX, topY + 17], [centerX + 4.5, topY + 17.3], [centerX + 8.5, topY + 18.5],
    [centerX + 11.8, topY + 20.8], [centerX + 13.9, topY + 24], [centerX + 14.8, topY + 27.6],
    [centerX + 15, topY + 31.5], [centerX + 14.4, topY + 33.2], [centerX + 12.8, topY + 34],
    [centerX - 12.8, topY + 34], [centerX - 14.4, topY + 33.2], [centerX - 15, topY + 31.5],
    [centerX - 14.8, topY + 27.6], [centerX - 13.9, topY + 24], [centerX - 11.8, topY + 20.8],
    [centerX - 8.5, topY + 18.5], [centerX - 4.5, topY + 17.3], [centerX, topY + 17],
  ], { color: "#FFFFFF", strokeWidth: 1.4 });
  shoulders.backgroundColor = "#FFFFFF";
  shoulders.roughness = 0;
  return [head, shoulders];
}

function entity(id, name, role, summary, x, y, width, height, fill, stroke) {
  const frame = scene.rect(x, y, width, height, {
    color: stroke, backgroundColor: fill, roughness: 0, strokeWidth: 1, roundness: null,
  });
  frame.id = id;
  const titleY = role === "person" ? 72 : 32;
  const texts = [
    text(x, y + 9, width, "«" + role + "»", 13, "#FFFFFF"),
    text(x, y + titleY, width, name, 18, "#FFFFFF"),
    text(x, y + titleY + 28, width, summary, 15, "#FFFFFF"),
  ];
  const glyph = role === "person" ? personSilhouette(x + width / 2, y + 31) : [];
  const block = scene.group([frame, ...glyph, ...texts]).withBindingTarget(frame);
  return { id, block, bounds: block.bounds, texts };
}

const visitor = entity("visitor", "Visitor", "person", "Requests a permit",
  0, 79, 158, 134, "#08427B", "#073B6F");
const portal = entity("permit-portal", "Permit Portal", "system", "Processes visitor permit\nrequests",
  364, 88, 222, 116, "#1168BD", "#3C7FC0");
const registry = entity("identity-registry", "Identity Registry", "external_system", "Verifies visitor identity",
  874, 42, 206, 90, "#576B7D", "#8A8A8A");
const mail = entity("mail-relay", "Mail Relay", "external_system", "Delivers permit emails",
  874, 160, 206, 90, "#576B7D", "#8A8A8A");
const blocks = [visitor, portal, registry, mail];

function link(id, source, target, caption, from = "right") {
  const { arrow, points } = layout.connectRouted(scene, source.block, target.block, {
    from, to: "left", path: "straight", bindings: true, color: line.color, strokeWidth: line.strokeWidth,
  });
  arrow.roughness = 0;
  arrow.endArrowhead = "triangle";
  const x = source.bounds.right;
  const width = target.bounds.left - x;
  const y = (points[0][1] + points.at(-1)[1]) / 2 - 32;
  const label = text(x + 14, y, width - 28, caption, 14);
  return { id, from: source.id, to: target.id, points, label: { id: label.id, bounds: scene.bounds([label]) } };
}

const edges = [
  link("submit-details", visitor, portal, "Submits visitor details"),
  link("verify", portal, registry, "Requests identity verification", { side: "right", slot: 0.37 }),
  link("send", portal, mail, "Requests permit delivery", { side: "right", slot: 0.63 }),
];

text(0, 270, 1080, "Key   ·   Dark blue silhouette card = person   ·   Bright blue = system in scope   ·   Grey = external system   ·   Arrow = request to its recipient", 14);
assertDiagramHealthy({ blocks, edges });
assertNativeBindings(scene.elements, { requireBoundArrows: true });
scene.write(process.argv[2] ?? "draw-code.excalidraw");
