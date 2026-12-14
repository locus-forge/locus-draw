# Common cases for arrows and annotations

## JavaScript connections

For JS/TS, [connect placed cards](javascript-layout.md#connections-and-routing)
with `layout.connect`. Aligned ports give a straight arrow. When facing ports
are offset with a clear passage, the default is a shallow curve. Reserve a corridor for an orthogonal route. Use a bound arrow if the cards will move.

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

Save as `seat.mjs` in the [consuming project](runtime.md#install-draw).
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
For movable notes, the [file tree example](js/type-file-tree.md) uses
`layout.calloutRail` with natively bound dashed arrows. Reserve that style
for annotations where readers can distinguish it from flow.

## Windowed walkthrough with numbered badges

When an annotated list, repository explorer, configuration file, or UI pane is too dense for direct leader arrows—or when adjacent rows carry multi-line explanations—drop the arrows altogether. Compose `layout.indentedTree(..., { framed: false, highlightStyle: "band" })` inside `layout.windowFrame(...)` on the left, then pair it with a height-equalized `layout.calloutRail(..., { connect: false, targetHeight, showPathPill: true })` on the right. Numbered badges (`1`–`6`) and full relative path pills keep lookup fast without arrow crossings, and every card moves cleanly in Excalidraw.

## Legacy ports

Use these rules for Locus Map and Draw sources that use `LM_*` and build with `--mode legacy`. Start with the direction a reader should follow through a card. Use the same row or column for a straight handoff. Give branches separate attachment points in the same order as their destinations. Reserve an outside path for work that goes back.

| What the reader follows | First choice |
| --- | --- |
| Down a column | Leave the bottom midpoint and enter the top midpoint. Reverse the sides to go up. [Vertical path and returns](#vertical-path-and-returns) |
| Across a row | Leave the right midpoint and enter the left midpoint. Reverse the sides to read right to left. [Horizontal path and several inputs](#horizontal-path-and-several-inputs) |
| Two alternatives that rejoin | Split the source side, keep the middle of each branch card free for entry and exit, then split the receiving side. [Research fork](#research-fork) |
| Two different kinds of rework | Give each return its own side, destination and label. [Vertical path and returns](#vertical-path-and-returns) |
| A card blocks the direct path | Compare the shortest clear passage with a longer outside path. Trace every line that crosses it. [Crossing or detour](#crossing-or-detour) |

## Read the side and fraction

`LM_Ports("ask-team", "bottom 0.75", "top 0.5")` attaches the tail to the question card three quarters of the way across its bottom side. The arrowhead meets the middle of the team's top side. With `Rel(ask, team, "parallel")`, the generated relation ID here is `ask-team`. Use the relation's actual ID when adapting the example.

Fractions on **top and bottom** increase from left to right. On **left and right** they increase from top to bottom. An authored fraction ranges from `0.1` to `0.9`. A side alone means `0.5`. A free endpoint can land closer to a corner. Use `0.25` and `0.75` when two arrowheads need distinct places on one side. Keep the source and destination order consistent so lines can reach their ports without crossing.

A **port** is the point on a card where the line starts or ends. A **bend** changes direction between those two points. A line with two smooth bends can still enter next to a corner. Change `LM_Ports` to move that attachment. Use `LM_LineShape(rounded)` or a relation-specific `LM_Shape` to round the turns. A fixed port locates an endpoint. The route shape and clearance determine the approach.

## Choose a card width before placing the branches

For a vertical process, build the longest title and body at reading size first. Keep the title on one line when the extra width fits the branch row. Keep deliberate line breaks in stage lists. Widening every card while leaving every column in place can widen the whole diagram. Bring the two researchers closer once their actual widths and the label corridors are known.

In the legacy DSL the author selects a profile with `LM_Profile`. The profile supplies the rectangle width, padding and fonts. Draw wraps the text within the available width and calculates height from the resulting lines, subject to the profile's minimum and maximum. In `editorial-v1` both ordinary and `wide` cards are 232 units wide. In `editorial-v2` both are 320 units wide. In `c4-reference-v1` the ordinary width is 264 and the `wide` tag selects 320. Switching profiles also changes the palette and text alignment. Ordinary PlantUML and JavaScript have their own sizing controls.

## Research fork

Assign each branch a separate exit ordered by destination. Use top and bottom midpoints on the intermediate cards, then enter the receiving edge in that same order. Check the incoming and outgoing bindings after moving each card.

## Horizontal path and several inputs

For a left-to-right handoff, use right and left sides. Order the target fractions by the vertical positions of the producers.

## Vertical path and returns

Keep the main path on one column. Bring a return around the outside and enter the card where work resumes.

## Crossing or detour

Route around the last occupied row when an upper lane would cross a request. Check the extra distance against the displaced label.

## What Draw chooses

In legacy mode Draw measures cards, looks for direct corridors and evaluates a bounded set of route and label candidates. Free ends can change sides. Scoring accounts for path length, turns, terminal segments, line crossings, close approaches and shared runs. It can favor a short route with ends near corners. It offers no general midpoint guarantee or author-adjustable corner penalty. `ROUTE_COMPARISON_LIMIT` means the search kept a feasible result when it reached its comparison budget. Inspect that result. The search does not certify a globally optimal layout.

Use `LM_Cell` and `LM_GridGap` for card placement, `LM_Ports` for endpoints, `LM_LabelAt` for a misplaced label, and `LM_Route` for a required passage. The compact half-step layout uses orthogonal turns. The other six examples use rounded turns. Ordinary PlantUML transfer preserves PlantUML's layout. See [legacy layout](layout.md) for route limits, defaults and fallback, and [transfer](transfer.md) for the ordinary PlantUML route.
