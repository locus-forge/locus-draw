import { Scene, assertDiagramHealthy, assertNativeBindings, layout } from "@locus-forge/locus-draw";

const output = process.argv[2] ?? "draw-code.excalidraw";
const scene = new Scene({ seed: 101 });
const ink = "#17375B";
const externalInk = "#35455B";
const muted = "#52647A";
const columnStep = 416;
const rowStep = 188;
const x = (column) => 120 + column * columnStep;
const y = (row) => 240 + row * rowStep;

scene.text(24, 29, "Visitor permit service", { size: 32, family: 2, color: "#2D3142" });

function personSilhouette(centerX, topY) {
  const head = scene.ellipse(centerX - 7, topY, 14, 14, { color: ink, strokeWidth: 1.4 });
  head.backgroundColor = ink;
  head.roughness = 0;
  const shoulders = scene.line([
    [centerX, topY + 17], [centerX + 4.5, topY + 17.3], [centerX + 8.5, topY + 18.5],
    [centerX + 11.8, topY + 20.8], [centerX + 13.9, topY + 24], [centerX + 14.8, topY + 27.6],
    [centerX + 15, topY + 31.5], [centerX + 14.4, topY + 33.2], [centerX + 12.8, topY + 34],
    [centerX - 12.8, topY + 34], [centerX - 14.4, topY + 33.2], [centerX - 15, topY + 31.5],
    [centerX - 14.8, topY + 27.6], [centerX - 13.9, topY + 24], [centerX - 11.8, topY + 20.8],
    [centerX - 8.5, topY + 18.5], [centerX - 4.5, topY + 17.3], [centerX, topY + 17],
  ], { color: ink, strokeWidth: 1.4 });
  shoulders.backgroundColor = ink;
  shoulders.roughness = 0;
  return [head, shoulders];
}

function entity(id, stereotype, name, role, column, row, width, { external = false, person = false } = {}) {
  const height = person ? 132 : 108;
  const left = x(column) - width / 2;
  const top = y(row) - height / 2;
  const body = scene.rect(left, top, width, height, {
    color: external ? "#97A4B2" : "#4B6F99",
    strokeWidth: 1.4,
  });
  body.id = id;
  body.roughness = 0;
  body.roundness = { type: 3, value: 8 };
  body.backgroundColor = external ? "#EFF1F4" : "#D9E8FA";
  const color = external ? externalInk : ink;
  const textOptions = { width: width - 24, align: "center", family: 2, color };
  const textTop = top + (person ? 54 : 14);
  const glyph = person ? personSilhouette(left + width / 2, top + 12) : [];
  const texts = [
    scene.text(left + 12, textTop, stereotype, { ...textOptions, size: 12 }),
    scene.text(left + 12, textTop + 18, name, { ...textOptions, size: 20 }),
    scene.text(left + 12, textTop + 46, role, { ...textOptions, size: 14 }),
  ];
  const block = scene.group([body, ...glyph, ...texts]).withBindingTarget(body);
  return { id, block, bounds: block.bounds, texts };
}

const visitor = entity("visitor", "«person»", "Visitor", "Starts permit requests", 0, 0, 210, { person: true });
const portal = entity("permit-portal", "«software system»", "Permit Portal", "Processes visitor permit requests", 1, 0, 264);
const identity = entity("identity-registry", "«external system»", "Identity Registry", "Verifies visitor identity", 2, -0.5, 224, { external: true });
const mail = entity("mail-relay", "«external system»", "Mail Relay", "Delivers issued permits", 2, 0.5, 224, { external: true });

function dependency(id, source, target, label, from = "right") {
  const { arrow, points } = layout.connectRouted(scene, source.block, target.block, {
    from,
    to: "left",
    path: "orthogonal",
    color: muted,
    bindings: true,
  });
  arrow.roughness = 0;
  const branch = source === portal;
  const labelWidth = branch ? 88 : 132;
  const labelCenter = branch ? target.bounds.left - 56 : (source.bounds.right + target.bounds.left) / 2;
  const lineCount = label.split("\n").length;
  const labelY = branch && target === mail
    ? target.bounds.centerY + 10
    : target.bounds.centerY - 26 - (lineCount - 1) * 17;
  const text = scene.text(labelCenter - labelWidth / 2, labelY, label, {
    color: muted,
    width: labelWidth,
    align: "center",
    family: 2,
    size: 14,
  });
  return { id, from: source.id, to: target.id, points, label: { id: text.id, bounds: scene.bounds([text]) } };
}

const edges = [
  dependency("submit-details", visitor, portal, "Submits details"),
  dependency("request-verification", portal, identity, "Requests\nverification", { side: "right", slot: 0.27 }),
  dependency("send-permit", portal, mail, "Sends\npermit", { side: "right", slot: 0.73 }),
];
assertDiagramHealthy({ blocks: [visitor, portal, identity, mail], edges });
assertNativeBindings(scene.elements);
scene.write(output);
