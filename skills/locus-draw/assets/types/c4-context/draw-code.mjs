import { Scene, assertDiagramHealthy, assertNativeBindings, layout } from "@locus-forge/locus-draw";

const output = process.argv[2] ?? "draw-code.excalidraw";
const scene = new Scene({ seed: 101 });
const ink = "#203244";
const muted = "#475b6d";
const blue = "#245c96";
const columnStep = 384;
const rowStep = 188;
const x = (column) => 105 + column * columnStep;
const y = (row) => 237 + row * rowStep;

scene.text(30, 29, "Visitor permit service", { size: 32, family: 2, color: ink });

function entity(id, name, role, column, row, width, shape = "rect") {
  const height = 84;
  const left = x(column) - width / 2;
  const top = y(row) - height / 2;
  const inScope = id === "permit-portal";
  const body = scene[shape](left, top, width, height, {
    color: inScope ? blue : "#718293",
    strokeWidth: inScope ? 2 : 1,
  });
  body.id = id;
  body.roughness = 0;
  body.backgroundColor = inScope ? "#e7f1fc" : "#f4f6f8";
  const textOptions = { width: width - 24, align: "center", family: 2 };
  const texts = [
    scene.text(left + 12, top + 18, name, { ...textOptions, size: 23, color: ink }),
    scene.text(left + 12, top + 50, role, { ...textOptions, size: 15, color: inScope ? blue : muted }),
  ];
  const block = scene.group([body, ...texts]).withBindingTarget(body);
  return { id, block, bounds: block.bounds, texts };
}

const visitor = entity("visitor", "Visitor", "Person", 0, 0, 150, "ellipse");
const portal = entity("permit-portal", "Permit Portal", "Processes visitor permit requests", 1, 0, 260);
const identity = entity("identity-registry", "Identity Registry", "External system", 2, -0.5, 212);
const mail = entity("mail-relay", "Mail Relay", "External system", 2, 0.5, 186);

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
  const labelWidth = branch ? 86 : 140;
  const labelCenter = branch ? target.bounds.left - 58 : (source.bounds.right + target.bounds.left) / 2;
  const lineCount = label.split("\n").length;
  const text = scene.text(labelCenter - labelWidth / 2, target.bounds.centerY - 26 - (lineCount - 1) * 17, label, {
    color: muted,
    width: labelWidth,
    align: "center",
    family: 2,
    size: 15,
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
