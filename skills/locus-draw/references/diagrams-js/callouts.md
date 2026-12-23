# Annotate JavaScript diagrams

Add callouts only when they explain non-obvious mechanism, metrics, or constraints that do not fit cleanly inside a card title or edge label. **Skip unrequested annotations and extra colors on small (`< 8` node) or self-explanatory diagrams.**

Choose **one** annotation form per diagram based on count and density:
- **`1–2` annotations with clear margin room:** place an adjacent note with a dot and arrowhead-free leader line ([callouts and leader lines](#callouts-and-leader-lines)) or a bound `layout.calloutRail(..., { connect: true })`.
- **`3+` annotations on any dense diagram** (architecture, flowchart, ERD, sequence, or file tree): place numbered pin circles (`layout.badge(scene, x, y, n)`) on the target elements and cluster all notes in one aligned side legend column (`layout.calloutRail(scene, items, { x, connect: false })`)—see [numbered badges and side legends](#windowed-walkthrough-with-numbered-badges).

**Four strict annotation rules:**
1. **Never annotate every node** (*if it annotates everything, it annotates nothing*).
2. **Never repeat text already shown on the node card or arrow label.**
3. **Never glue a side-legend card next to its numbered pin circle**—pins stay on the targets while the numbered legend column sits cleanly in the margin.
4. **Never mix direct leader-line callouts and numbered pins + side legend in the same diagram.**

## Callouts and leader lines

In an **annotated diagram**, a **callout** explains one visible detail.
A **leader line** connects that detail to the note. It carries no data or
control flow and adds no semantic edge. Put a dot on the detail and run a
thin line without an arrowhead to the margin beside the text. Keep flow
arrows visually distinct. If leaders would cross or cover labels, switch to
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

When any diagram carries **`3+` annotations**—or when an annotated architecture, flowchart, schema, repository explorer, configuration file, or UI pane is too dense for direct leader lines—drop the leader lines altogether. Attach numbered pin circles (`layout.badge(scene, x, y, n)`) to the target cards (or compose `layout.indentedTree(..., { framed: false, highlightStyle: "band" })` inside `layout.windowFrame(...)` on the left for directory/code panes) and pair them with a clustered right-hand `layout.calloutRail(..., { connect: false, targetHeight, showPathPill: true })` legend column. Numbered badges (`1`–`10`) keep lookup fast across dense layouts without crossing flow arrows, and every card moves cleanly in Excalidraw.
