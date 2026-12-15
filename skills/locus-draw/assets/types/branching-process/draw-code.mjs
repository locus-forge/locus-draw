import { Scene, assertDiagramHealthy, assertNativeBindings, layout } from "@locus-forge/locus-draw";

const output = process.argv[2] ?? "draw-code.excalidraw";
const scene = new Scene({ seed: 105 });
const ink = "#203244";
const muted = "#475b6d";
const blue = "#245c96";
const columnStep = 246;
const rowStep = 262;
const x = (column) => 106 + column * columnStep;
const y = (row) => 138 + row * rowStep;

scene.text(28, 27, "Delivery exception", { size: 32, family: 2, color: ink });

function activity(id, label, column, row, width, height, shape = "rect") {
  const left = x(column) - width / 2;
  const top = y(row) - height / 2;
  const decision = shape === "diamond";
  const frame = scene[shape](left, top, width, height, {
    color: decision ? blue : "#718293",
    strokeWidth: decision ? 2 : 1,
  });
  frame.id = id;
  frame.roughness = 0;
  frame.backgroundColor = decision ? "#e7f1fc" : "#f4f6f8";
  const text = scene.text(left + 16, y(row) - 24, label, {
    size: 20,
    width: width - 32,
    family: 2,
    color: ink,
    align: "center",
  });
  const block = scene.group([frame, text]).withBindingTarget(frame);
  return { id, block, bounds: block.bounds, texts: [text] };
}

const scanned = activity("parcel-scanned", "Parcel\nscanned", 0, 0, 152, 72, "ellipse");
const check = activity("check-address", "Check delivery\naddress", 1, 0, 174, 74);
const valid = activity("address-valid", "Address\nvalid?", 2, 0, 158, 104, "diamond");
const dispatch = activity("send-to-dispatch", "Send parcel\nto Dispatch", 3, 0, 166, 74);
const correction = activity("request-correction", "Ask sender to\ncorrect address", 2, 0.5, 198, 74);

function label(content, left, top, width, align = "center") {
  const text = scene.text(left, top, content, { color: muted, size: 16, width, align, family: 2 });
  return { id: text.id, bounds: scene.bounds([text]) };
}

function connect(id, source, target, from = "right", to = "left", guard) {
  const { arrow, points } = layout.connectRouted(scene, source.block, target.block, {
    from, to, path: "straight", bindings: true, color: muted,
  });
  arrow.roughness = 0;
  return { id, from: source.id, to: target.id, points, label: guard };
}

// The correction lane returns to the check itself, not to the decision result.
const retryPoints = [
  [correction.bounds.left, correction.bounds.centerY],
  [check.bounds.centerX, correction.bounds.centerY],
  [check.bounds.centerX, check.bounds.bottom],
];
const retryArrow = scene.arrow(retryPoints, { color: muted, roughness: 0 });
const retryRoute = retryArrow.points.map(([dx, dy]) => [retryArrow.x + dx, retryArrow.y + dy]);

const edges = [
  connect("scan-to-check", scanned, check),
  connect("check-to-decision", check, valid),
  connect("valid-to-dispatch", valid, dispatch, "right", "left", label("Valid", x(2.5) - 29, y(0) - 27, 58)),
  connect("invalid-to-correction", valid, correction, "bottom", "top", label("Invalid", x(2) + 12, y(0) + 61, 70, "left")),
  {
    id: "correction-to-recheck",
    from: correction.id,
    to: check.id,
    points: retryRoute,
    label: label("After sender\ncorrects address", x(1) + 16, y(0.5) + 11, 120),
  },
];
assertDiagramHealthy({ blocks: [scanned, check, valid, dispatch, correction], edges });
assertNativeBindings(scene.elements);
scene.write(output);
