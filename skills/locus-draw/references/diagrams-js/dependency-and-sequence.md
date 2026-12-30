# Share data between JavaScript views

[Confirm or cancel](#one-dependency-two-calls) · [Twenty messages](#twenty-messages-on-one-canvas)

## One dependency, two calls

Why does a reservation need two calls to the same service? First read the
dependencies, then the exchange. Inventory issues a hold token. The API
uses it to confirm the hold before returning a reservation number.
Each dependency persists across scenarios. This example checks direct
calls and their reversed replies against an intentionally complete list of
dependencies. For a partial overview, reconcile a new link against the real
source before extending the model. Each call or reply has its own
ID and position in the message array. The two views share participant IDs
and names in local data. The inventory service belongs behind the API.
Check both the dependency and the caller for each message. A direct call
from Client to Inventory would bypass the intermediary, even if it built successfully.

Save this as `reservation.mjs` in a project with [Draw installed](../setup/installation.md#install-draw).
Use a Draw build with classic sequences. Record the version you use when
adapting this example. The caption reads the producing package.

```js
// Purpose: How one dependency supports two calls
// Output format: Two single images
// Composition: Dependency graph + sequence diagram
// Authored with: Locus Draw 0.11.0 (development checkout with classic sequences)
import { createRequire } from "node:module";
import { buildDiagramSpec, layout, nodeCard, Scene } from "@locus-forge/locus-draw";

const [out, inventoryName = "Inventory", action = "confirm"] = process.argv.slice(2);
if (!out || !["confirm", "cancel"].includes(action)) {
  throw new Error("Expected output directory, optional inventory name and confirm or cancel");
}
const reservation = {
  participants: [
    { id: "client", name: "Client", role: "Starts a reservation" },
    { id: "api", name: "Reservation API", role: "Coordinates booking" },
    { id: "stock", name: inventoryName, role: "Owns seat availability" },
  ],
  dependencies: [
    { id: "booking", from: "client", to: "api", label: "Requests a seat" },
    { id: "holds", from: "api", to: "stock", label: "Uses seat holds" },
  ],
  messages: [
    { id: "reserve", from: "client", to: "api", label: "Reserve seat", kind: "call" },
    { id: "hold", from: "api", to: "stock", label: "Hold seat", kind: "call" },
    { id: "token", from: "stock", to: "api", label: "Hold token", kind: "return" },
    ...(action === "confirm" ? [
      { id: "confirm", from: "api", to: "stock", label: "Confirm hold", kind: "call" },
      { id: "confirmed", from: "stock", to: "api", label: "Confirmed", kind: "return" },
      { id: "number", from: "api", to: "client", label: "Reservation number", kind: "return" },
    ] : [
      { id: "cancel", from: "api", to: "stock", label: "Cancel hold", kind: "call" },
      { id: "cancelled", from: "stock", to: "api", label: "Cancelled", kind: "return" },
      { id: "notice", from: "api", to: "client", label: "Reservation cancelled", kind: "return" },
    ]),
  ],
};

const { participants, dependencies, messages } = reservation;
// This model lists every direct call. A return reverses that dependency.
for (const { id, kind, from, to } of messages) {
  const [caller, callee] = kind === "return" ? [to, from] : [from, to];
  if (!dependencies.some(link => link.from === caller && link.to === callee)) {
    throw new Error(`Check ${id}: no direct call from ${caller} to ${callee}`);
  }
}
const structure = new Scene();
structure.text(0, 0, "How booking depends on seat availability", { size: 24 });
const cards = new Map();
for (const [i, { id, name, role }] of participants.entries()) {
  const card = nodeCard(structure, {
    id, title: name, rows: [{ text: role, size: 15 }], x: i * 400, y: 64,
    width: 240, minHeight: 86, titleSize: 20, backgroundColor: "#eef6ff", strict: true,
  });
  cards.set(id, card.block);
}
for (const { from, to, label } of dependencies) {
  layout.connectRouted(structure, cards.get(from), cards.get(to), { label, labelSize: 15, bindings: true });
}

const sequence = buildDiagramSpec({
  template: "sequence.interaction",
  presentation: "classic",
  title: action === "confirm" ? "How a hold becomes a reservation" : "How a hold is cancelled",
  participants: participants.map(({ id, name }) => ({ id, name })),
  messages,
  phases: [
    { id: "request", beforeMessage: "reserve", label: "Obtain a hold" },
    { id: "outcome", beforeMessage: messages[3].id, label: action === "confirm" ? "[confirm requested]" : "[cancel requested]" },
  ],
  notes: [{ id: "use", message: messages[3].id, text: "Uses the returned hold token" }],
});
if (!sequence.ok) throw new Error(JSON.stringify(sequence.diagnostics));
for (const issue of sequence.diagnostics) console.warn(issue);

const { version } = createRequire(import.meta.url)("@locus-forge/locus-draw/package.json");
const product = version ? `Locus Draw ${version}` : "Locus Draw";
for (const [view, scene] of [["structure", structure], ["sequence", sequence.scene]]) {
  const { left, bottom } = scene.bounds();
  scene.text(left, bottom + 24, `${product} · One inventory link, two calls · ${view}`,
    { size: 14, color: "#475569", family: 2 });
  await scene.export(`${out}/${view}`);
}
```

```sh
# For official Excalidraw restore, set CHROMIUM_PATH to a working Chrome or Chromium executable.
# Use fresh output directories.
node reservation.mjs out/base
node reservation.mjs out/rename "Seat Inventory"
node reservation.mjs out/cancel Inventory cancel
```

Inspect `scene.excalidraw`, `scene.png` and `diagnostics.json` in each
`structure` and `sequence` directory under the chosen output. Check
`checks.renderer` and `checks.officialRestore` in each report. Only
[Chromium export](authoring.md#export-a-scene-and-png) performs
official Excalidraw restore. A static `resvg` image cannot verify it.

- **Base** — Follow Client → Reservation API → Inventory. The two bound
  arrows describe dependencies. In the [sequence](type-sequence.md)
  read six messages top to bottom. Trace both API calls, both replies
  and the final reply to Client. The second phase names the selected outcome. Message arrows are editable and unbound.
  After moving a participant, rebuild from source to realign the lifelines
  and arrows. Dragging a card alone will not reroute those messages.
- **Rename** — Find Seat Inventory in both views. The shared ID, endpoints,
  order and placement code stay the same.
- **Cancel** — Keep the original dependencies and the first three messages.
  After Hold token, find Cancel hold, Cancelled and Reservation cancelled,
  each with a new ID in the source. Only the sequence should change.
- **Wrong caller** — change only the sender of `hold` to `client`.
  The script stops before export. Verify the actor in the implementation
  before changing a dependency to make a check pass.

## Twenty messages on one canvas

When every exchange matters, use `layoutSequence` for the coordinates and
draw the marks with `Scene`. This manual composition shows a batch of ten
seat holds. The API waits for each reply before making the next call.
It would be misleading for concurrent requests. A single guarded scenario
or a split by outcome usually reads better when individual rows add no information.

Save as `batch.mjs` in the consuming project.

```js
// Purpose: Verify one acknowledgement per seat
// Output format: Single editable drawing and image
// Composition: Sequence diagram
// Authored with: Locus Draw 0.11.0
import { Scene, measureText } from "@locus-forge/locus-draw";
import { layoutSequence } from "@locus-forge/locus-draw/graph-layout";

const participants = [
  { id: "api", name: "Reservation API", width: 188, height: 44 },
  { id: "stock", name: "Inventory", width: 188, height: 44 },
];
const messages = [];
for (let n = 1; n <= 10; n++) {
  messages.push(
    { id: "hold-" + n, from: "api", to: "stock", label: "Hold seat A" + n, kind: "call" },
    { id: "token-" + n, from: "stock", to: "api", label: "Token for A" + n, kind: "return" },
  );
}
const rows = messages.map((m, i) => ({ ...m, label: (i + 1) + ". " + m.label }));
const plan = layoutSequence({ participants, messages: rows, wrapLabels: true, labelFontSize: 15 });
const scene = new Scene();
const ink = { color: "#20384D", roundness: null, roughness: 0 };
const type = { family: 2, color: ink.color, align: "center", size: 15 };
for (const { id, name } of participants) {
  const box = plan.boxes.get(id);
  const frame = scene.rect(box.x, box.y, box.width, box.height, { ...ink, backgroundColor: "#E7F0F8" });
  frame.id = id;
  const title = scene.text(box.x, box.y + 12, name, { ...type, width: box.width });
  scene.group([frame, title]);
  const line = plan.lifelines.get(id);
  const x = line.x + line.width / 2;
  scene.line([[x, line.y], [x, line.y + line.height]], { ...ink, strokeWidth: 1, dashed: true });
}
const centers = [...plan.lifelines.values()].map(line => line.x + line.width / 2);
const labelWidth = centers[1] - centers[0] - 32;
for (const { id, kind } of rows) {
  const { x, y, points } = plan.edgeGeometry.get(id);
  const arrow = scene.arrow(points.map(([dx, dy]) => [x + dx, y + dy]),
    { ...ink, dashed: kind === "return", endArrowhead: "triangle" });
  arrow.id = id;
  const { text, centerX } = plan.messageLabels.get(id);
  const { height } = measureText(text, { size: type.size });
  scene.text(centerX - labelWidth / 2, y - height - 10, text, { ...type, width: labelWidth });
}
const { left, top, width } = scene.bounds();
scene.text(left, top - 72, "Sequence · Ten seat holds", { ...type, width, size: 20 });
scene.text(left, top - 38, "Solid arrow = call · Dashed arrow = reply", { ...type, width });
await scene.export(process.argv[2]);
```

```sh
node batch.mjs out/batch
```

Follow the trace at reading zoom. Verify all ten return arrows point back to
Reservation API and the last token is for A10. This example uses two equal
headers and measures the space between lifelines. For more participants,
measure each caption in the gap selected for it. The saved arrows are editable and unbound.

To adapt the single-canvas layout, supply measured participants, ordered
messages, `wrapLabels: true` and `labelFontSize`. Draw the returned boxes,
lifelines and message labels. Offset every `edgeGeometry` point by the path's
`x` and `y` so a self-loop keeps its corners. Preserve `roundness: null`.
Use `endArrowhead: "triangle"` for calls and replies with `dashed: true`
only on replies. Use `endArrowhead: "arrow"` on a solid line for an
asynchronous send. Include each mark you use in the key.
