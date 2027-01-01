# Annotate JavaScript diagrams

Keep a necessary explanation visible even on a small diagram. Label the
card or arrow directly when possible. Use a callout when readers need more
room to understand a mechanism, metric or condition. Skip decorative notes.

Choose one annotation form per diagram. Each note should add something
the card or arrow does not already say.

- For one or two callouts with clear margins, use [leader lines](#callouts-and-leader-lines)
  or a bound `layout.calloutRail(..., { connect: true })`.
- For three or more callouts or crowded leaders, use [numbered pins](#windowed-walkthrough-with-numbered-badges).
  Keep pins on the targets and align their notes in the margin.

## Place a rail beside a moving group

For a tree or panel that will move, use `scene.calloutRail` and supply the
anchor block. Each note follows the final height of its anchor as far as
the preceding note and minimum gap allow. Use a top-level row so the rail
has room to grow. A tree row accepts `name`, `title` or `label`. Set
`highlighted: true` for a bindable row. Use `notes.port("entry")` for the card.

```js
import { Scene, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 42 });
const tree = layout.indentedTree(scene, {
  name: "Guide", children: [{ id: "start", name: "intro.md", highlighted: true }],
});
const notes = scene.calloutRail([{
  id: "entry", anchor: tree.rows.start.anchorBlock,
  title: "Start here", body: "Check the prerequisites before installing.",
}]);
scene.setRoot(layout.row([tree.block, notes], { gap: 72 }));
scene.write("guide.excalidraw");
```

## Callouts and leader lines

In an **annotated diagram**, a **callout** explains one visible detail.
A **leader line** connects that detail to the note. It carries no data or
control flow and adds no semantic edge. Put a dot on the detail and run a
thin line without an arrowhead to the margin beside the text. Keep flow
arrows visually distinct; when a record's key selects a group total,
[start a directed arrow in the key cell](grouped-sums-and-set-overlap.md#trace-a-grouped-sum-from-its-keys)
rather than annotating the amount. If leaders would cross or cover labels, switch to
[matching numbers](#windowed-walkthrough-with-numbered-badges).

**Prompt**

```text
Annotate [view] for [audience]. Mark [detail] with a dot. Draw a line without an arrowhead from the dot to a short callout explaining [meaning]. Keep [nearby content] clear.
```

**Example**

```text
Annotate the seat picker for a visitor. Mark the edge of A3 with a dot. Draw a line without an arrowhead to a note explaining that A3 is selected on screen and has no hold yet. Keep the seat numbers clear.
```

Save as `seat.mjs` in the [consuming project](../setup/installation.md#install-draw).
For any other detail, pass its visible attachment point to `callout`.
Here the right edge faces an empty margin.

```js
// Purpose: Distinguish selection from a hold
// Output format: Single image
// Composition: Annotated UI wireframe
// Authored with: Locus Draw 0.8.2
import { createRequire } from "node:module";
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene({ style: "default" });
const ink = "#17354a", teal = "#07675d";
function callout(x, y, text) {
  scene.line([[x, y], [x + 72, y]], { color: teal, strokeWidth: 1.5, roughness: 0 });
  scene.ellipse(x - 4, y - 4, 8, 8, {
    color: teal, backgroundColor: teal, fillStyle: "solid", roughness: 0,
  });
  scene.text(x + 86, y - 24, text, { color: ink, size: 19, family: 2 });
}

scene.text(0, 0, "Selection comes before confirmation", { color: ink, size: 26, family: 2 });
for (const [i, name] of ["A1", "A2", "A3"].entries()) {
  const selected = name === "A3";
  const seat = scene.rect(i * 98, 64, 80, 60, {
    color: selected ? teal : "#9aaebc", backgroundColor: selected ? "#cff5ec" : "#ffffff",
    fillStyle: "solid", roughness: 0,
  });
  scene.text(seat.x + 26, seat.y + 17, name, { color: ink, size: 21, family: 2 });
  if (selected) callout(seat.x + seat.width, seat.y + seat.height / 2,
    "A3 is selected on screen.\nIt has no hold yet.");
}
const { version } = createRequire(import.meta.url)("@locus-forge/locus-draw/package.json");
const product = version ? `Locus Draw ${version}` : "Locus Draw";
scene.text(0, 164, `${product} · Seat selection · Annotated wireframe`,
  { color: "#50677a", size: 15, family: 2 });
await scene.export(process.argv[2]);
```

```sh
# Use a fresh output directory.
node seat.mjs out/seat
```

Trace the line back from the note at reading size. Does it end on A3 alone?
This manual line is unbound. Rebuild after moving the target in the source.
For movable notes, the [file tree example](type-file-tree.md) uses
`layout.calloutRail` with natively bound dashed arrows. Reserve that style
for annotations where readers can distinguish it from flow.

## Windowed walkthrough with numbered badges

For three or more callouts, or when direct leaders would cross, place
`layout.badge(scene, x, y, n)` on each target. Pair the pins with a side
column of notes using `layout.calloutRail(..., { connect: false, targetHeight, showPathPill: true })`.
On a large canvas, keep each region's notes in its own margin so the reader
can see the pin and explanation together at reading zoom. Keep numbers unique.

For a directory pane, place `layout.indentedTree(..., { framed: false, highlightStyle: "band" })`
inside `layout.windowFrame(...)` to the left of the notes.
