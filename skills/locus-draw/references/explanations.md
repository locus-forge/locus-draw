# Choose the explanation

Keep the original question, audience, evidence and constraints. Finish
“After looking, the reader can …” in one sentence. Start with whichever
choice the user made. For a named notation, go straight to [diagram types](diagram-types.md)
and the chosen route's limits.

| Start with | Decide | Example |
| --- | --- | --- |
| [Reader questions](reader-questions.md) | What the reader should understand or do | Why can a selected seat become unavailable? |
| [Output formats](output-formats.md) | What the recipient gets and in what order | One image, a deck or a static storyboard |
| [Visual forms](visual-forms.md) | What the whole drawing or one part looks like | A wireframe beside a service schematic |

Use only the prompts you need. Replace bracketed fields with the same facts
across views. Combine them for this request. Keep file type separate.
For example, change one image to three frames while keeping the hold rule,
or keep the image and switch from explaining the rule to showing how to book.
A [deck](output-formats.md#slide-deck) can combine several forms.
A [composite diagram](visual-forms.md#composite-diagram) can itself contain diagrams.

- **How does it work?** Show [architecture and change](reader-questions.md#architecture-and-change).
  State the supported scope. Connect responsibilities and state to a change,
  the rule that affects it and the result that returns. Screen order cannot
  establish the architecture. Recover missing facts, state the limit or ask
  one material question.
- **How do I do it?** Give a [procedure](reader-questions.md#procedure) with
  exact actions and a completion check. Removing buttons or changing the
  title cannot turn it into a system explanation.
- **Will it fit?** Keep the requested notation, level and medium. If a view
  would omit a fact or Draw cannot deliver the requested file, explain the
  gap and get agreement before adding a view, changing format or offering
  stills in place of live UI, CAD, a slide file or a video.

Read the title alone. Does it name the principle or the user's action?
Hide the title, controls and badges. Can the reader still trace the rule
and its effect? Restore the controls to check a procedure. Separate what
is visible, stated only in text, interactive or missing. Trace endpoints
at the intended size. For an independent check, preserve the reader's
first account before giving hints. [Check the export](checks.md) separately.

## Source record

In new or substantially revised sources, record the reader's purpose, whole
output, composition and authoring version. Use four plain comment lines
after any required prologue. The question can follow separately. Keep
strict JSON unchanged. Avoid block comments and reserved metadata. Check
for dropped comments after conversion.

```js
// Purpose: Architecture and change
// Output format: Slide deck
// Composition: C4 container diagram + sequence diagram
// Authored with: Locus Draw [authoring version]
```

```js
// Purpose: Visual concept
// Output format: Single image
// Composition: Free illustration
// Authored with: Locus Draw [authoring version]
```

For both PlantUML routes, place single-quote lines immediately after the
opening `@start…` directive. Omit Draw attribution for native-only work.

```plantuml
@startuml
' Purpose: Message sequence
' Output format: Single image
' Composition: Sequence diagram
' Authored with: Locus Draw [authoring version]
Client -> API : Request
API --> Client : Reply
@enduml
```

## Build caption

Resolve Draw in the project that actually authors or builds the source.
Use the manifest beside the loaded module if the command runs elsewhere.
For a [global installation](runtime.md#projects-without-local-node_modules)
use the same Node and package resolution as the authoring command.

```sh
# Run from the consuming project. A nearer installation takes precedence.
node -p 'require("@locus-forge/locus-draw/package.json").version'
```

Use `unknown` for an unresolved authoring version. A rebuild leaves that
history intact. For a new example put `[Product] [build version] · [purpose] · [composition]`
outside the reading path. Credit each producing product where relevant.
Omit unknown visible versions. Use unbound text or a supported footer,
preserving existing text and separate draft or revision notices. Put the
caption beside constrained exports and respect an unchanged or bare design.
Never add a domain object for attribution. Refresh or remove stale static
versions before delivery and inspect the rendered caption. Rebuilding alone
does not update static text.

## One dependency, two calls

Why does a reservation need two calls to the same service? First read the
dependencies, then the exchange. Inventory issues a hold token. The API
uses it to confirm the hold before returning a reservation number.
Each dependency persists across scenarios. Each call or reply has its own
ID and position in the message array. The two views share participant IDs
and names in local data.

Save this as `reservation.mjs` in a project with [Draw installed](runtime.md#install-draw).
The authoring version below records this example's origin. When adapting
it, record the version you use. The caption reads the producing package.

```js
// Purpose: How one dependency supports two calls
// Output format: Two single images
// Composition: Dependency graph + sequence diagram
// Authored with: Locus Draw 0.8.2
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
  title: action === "confirm" ? "How a hold becomes a reservation" : "How a hold is cancelled",
  participants: participants.map(({ id, name }) => ({ id, name })),
  messages,
  notes: [{ id: "use", message: messages[3].id, text: "Uses the returned hold token" }],
});
if (!sequence.ok) throw new Error(JSON.stringify(sequence.diagnostics));
for (const issue of sequence.diagnostics) console.warn(issue);

const { version } = createRequire(import.meta.url)("@locus-forge/locus-draw/package.json");
const product = version ? `Locus Draw ${version}` : "Locus Draw";
for (const [view, scene] of [["structure", structure], ["sequence", sequence.scene]]) {
  const { left, bottom } = scene.bounds();
  scene.text(left, bottom + 24, `${product} · One inventory link, two calls · ${view}`,
    { size: 14, color: "#475569" });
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
[Chromium export](javascript-authoring.md#export-a-scene-and-png) performs
official Excalidraw restore. A static `resvg` image cannot verify it.

- **Base** — Follow Client → Reservation API → Inventory. The two bound
  arrows describe dependencies. In the [sequence](js/type-sequence.md)
  read six messages top to bottom. Trace both API calls, both replies
  and the final reply to Client. Message arrows are editable and unbound.
  After moving a participant, rebuild from source to realign the lifelines
  and arrows. Dragging a card alone will not reroute those messages.
- **Rename** — Find Seat Inventory in both views. The shared ID, endpoints,
  order and placement code stay the same.
- **Cancel** — Keep the original dependencies and the first three messages.
  After Hold token, find Cancel hold, Cancelled and Reservation cancelled,
  each with a new ID in the source. Only the sequence should change.
