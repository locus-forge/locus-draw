# Common Cases — choosing arrow ports

## JavaScript connections

For JS/TS, [connect placed cards](javascript-layout.md#connections-and-routing)
with `layout.connect`. Aligned ports give a straight arrow. When facing ports
are offset with a clear passage, the default is a shallow curve. The same
endpoints below show a direct diagonal, the default curve, and an orthogonal
route for a reserved corridor.

![The same offset ports connected by a direct diagonal, a shallow curve, and a rounded orthogonal route](../assets/common-cases/offset-routing.png)

[JavaScript comparison source](../assets/common-cases/offset-routing.mjs) · [Editable scene](../assets/common-cases/offset-routing.excalidraw) · [Full PNG](../assets/common-cases/offset-routing.png)

For a bound arrow that follows the cards when moved, see the
[Review to Build source](../assets/common-cases/review-build.mjs) and its
[editable scene](../assets/common-cases/review-build.excalidraw).

## Windowed walkthrough with numbered badges

When an annotated list, repository explorer, configuration file, or UI pane is too dense for direct leader arrows—or when adjacent rows carry multi-line explanations—drop the arrows altogether. Compose `layout.indentedTree(..., { framed: false, highlightStyle: "band" })` inside `layout.windowFrame(...)` on the left, then pair it with a height-equalized `layout.calloutRail(..., { connect: false, targetHeight, showPathPill: true })` on the right. Numbered badges (`1`–`6`) and full relative path pills keep lookup fast without arrow crossings, and every card moves cleanly in Excalidraw.

![Windowed repository walkthrough with numbered badges on the left and structured notes on the right](../assets/common-cases/windowed-badges.png)

[Windowed badges source](../assets/common-cases/windowed-badges.mjs) · [Editable scene](../assets/common-cases/windowed-badges.excalidraw) · [Full PNG](../assets/common-cases/windowed-badges.png)

## PlantUML legacy examples

Use these examples for Locus Map and Draw sources that use `LM_*` and build with `--mode legacy`. Start with the direction a reader should follow through a card. Use the same row or column for a straight handoff. Give branches separate attachment points in the same order as their destinations. Reserve an outside path for work that goes back.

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

![Two wide researcher cards between the main guides with clarification on the review level](../assets/common-cases/compact-research.png)

[Compact layout source](../assets/common-cases/compact-research.puml) · [Editable scene](../assets/common-cases/compact-research.excalidraw) · [Full PNG](../assets/common-cases/compact-research.png)

Here the main guide is at `x=780` and one horizontal step is 360 units. The 320-unit researcher cards have centers at 600 and 960, half a step to each side. This leaves a 40-unit gap between the branches. Clarification shares the third level with review, leaving an outside lane back to the question. Legacy `LM_Cell` takes integer indices. The example uses `LM_Position` for all five cards, subtracting half the width from each center to obtain the left edge.

## Research fork

The question goes to one researcher or to a team. Both send findings to review. The first image leaves all ports free. In the second, the four cells, labels and rounded shape are identical. Only the four port declarations change the drawing.

**Before · automatic ports.** Both arrows on the team meet its left edge close to a corner.

![Automatic ports on the research fork](../assets/common-cases/fork-auto.png)

[Before source](../assets/common-cases/fork-auto.puml) · [Editable scene](../assets/common-cases/fork-auto.excalidraw) · [Full PNG](../assets/common-cases/fork-auto.png)

**After · chosen ports.** Follow the flow downward through either researcher. Each has one arrow entering at the top midpoint and one leaving at the bottom midpoint.

![The same research fork with top and bottom midpoint ports on each researcher](../assets/common-cases/fork-ports.png)

[After source](../assets/common-cases/fork-ports.puml) · [Editable scene](../assets/common-cases/fork-ports.excalidraw) · [Full PNG](../assets/common-cases/fork-ports.png)

```plantuml
LM_Ports("ask-solo", "bottom 0.25", "top 0.5")
LM_Ports("ask-team", "bottom 0.75", "top 0.5")
LM_Ports("solo-review", "bottom 0.5", "top 0.25")
LM_Ports("team-review", "bottom 0.5", "top 0.75")
```

| Measured in the exported scene | Automatic | Chosen ports |
| --- | ---: | ---: |
| Where the incoming arrow meets the team | left 0.0204 | top 0.5 |
| Where the outgoing arrow leaves the team | left 0.9796 | bottom 0.5 |
| Ends in the outer 15% of their side, out of eight | 8 | 0 |
| Question-to-team line length in canvas units | 200.30 | 373.48 |
| Intersecting line pairs | 0 | 0 |

The extra distance buys a consistent reading direction through both researchers. The near-corner count describes this comparison. It uses the distance **along the touched side** to its nearer corner, divided by side length, with a cutoff below 0.15.

## Horizontal path and several inputs

Three producers feed one editable scene. The central handoff is a single horizontal segment of 120 canvas units. The upper and lower producers enter the same left side in their vertical order, at `0.25` and `0.75`. The middle producer keeps `0.5`. Here the three tips are 24 units apart on a 96-unit side. If the arrowheads or labels crowd together on a smaller card, try another free side or move a producer before adding more fractions.

![Three producers enter distinct ports on the scene card](../assets/common-cases/merge-horizontal.png)

[Source](../assets/common-cases/merge-horizontal.puml) · [Editable scene](../assets/common-cases/merge-horizontal.excalidraw) · [Full PNG](../assets/common-cases/merge-horizontal.png)

## Vertical path and returns

Read the right column from question to assessment. Each forward arrow runs from bottom center to top center. The two handoffs below **Review findings** are 88 canvas units long. A map edit returns up the outside right side of the column. Both requests to **Clarify facts** travel up the left. The more distant assessment takes the outer lane and enters the bottom at 0.34. The nearer reviewer enters at 0.66. The return to research leaves the top midpoint. Separate inputs let the reader trace each request to its own arrowhead.

![A straight four-step column with separate paths back to the author and to clarification](../assets/common-cases/returns.png)

[Source](../assets/common-cases/returns.puml) · [Editable scene](../assets/common-cases/returns.excalidraw) · [Full PNG](../assets/common-cases/returns.png)

For the map edit, `LM_Ports("assess-author", "right", "right")` puts both ends on the outside. For the recheck, `LM_Ports("assess-clarify", "left", "bottom 0.34")` reserves the opposite side of the assessment. The router finds both paths from those endpoints. The source supplies no waypoints.

## Crossing or detour

**Review facts** occupies the direct corridor between **Copy evidence** and **Archive copy**. The short passage above the card crosses the review request once. The lines represent independent actions. A crossing has no junction or handoff.

![The copy travels above the reviewer and crosses the incoming review request](../assets/common-cases/crossing.png)

[Upper route source](../assets/common-cases/crossing.puml) · [Editable scene](../assets/common-cases/crossing.excalidraw) · [Full PNG](../assets/common-cases/crossing.png)

The lower passage clears both the reviewer and the other arrow. At the same positions and ports, the copy route grows from **621.54 to 747.31 canvas units**. The intersecting-pair count drops from **one to zero**. Both versions enter **zero unrelated cards**. Choose the lower passage when a reader might mistake the crossing for a dependency. The shorter upper passage fits when that single crossing reads clearly.

![The copy travels below the reviewer and clears the request](../assets/common-cases/detour.png)

[Lower route source](../assets/common-cases/detour.puml) · [Editable scene](../assets/common-cases/detour.excalidraw) · [Full PNG](../assets/common-cases/detour.png)

These fixed-position examples use `LM_Route` to make the comparison repeatable. The source changes the two interior waypoints from `y=250` to `y=430`. Use measured waypoints only when the passage itself matters. Supply both port sides, keep orthogonal segments axis-aligned and recheck clearance after moving or resizing a card.

## What Draw chooses

In legacy mode Draw measures cards, looks for direct corridors and evaluates a bounded set of route and label candidates. Free ends can change sides. Scoring accounts for path length, turns, terminal segments, line crossings, close approaches and shared runs. It can favor a short route with ends near corners. It offers no general midpoint guarantee or author-adjustable corner penalty. `ROUTE_COMPARISON_LIMIT` means the search kept a feasible result when it reached its comparison budget. Inspect that result. The search does not certify a globally optimal layout.

Use `LM_Cell` and `LM_GridGap` for card placement, `LM_Ports` for endpoints, `LM_LabelAt` for a misplaced label, and `LM_Route` for a required passage. The compact half-step layout uses orthogonal turns. The other six examples use rounded turns. Ordinary PlantUML transfer preserves PlantUML's layout. See [legacy layout](layout.md) for route limits, defaults and fallback, and [transfer](transfer.md) for the ordinary PlantUML route.

## Reproduce the examples

Run from a project with Draw available. Set `CHROMIUM_PATH` to its existing Chromium executable. Choose a fresh output directory for each build. The command below locates the examples relative to the installed skill and rebuilds all seven.

```sh
cases=$(node --input-type=module -e 'import {fileURLToPath} from "node:url"; console.log(fileURLToPath(new URL("assets/common-cases/", import.meta.resolve("@locus-forge/locus-draw/skill"))))')
out=$(mktemp -d)
for source in "$cases"/*.puml; do
  name=$(basename "$source" .puml)
  npx --no-install locus-draw build --mode legacy --source "$source" --out-dir "$out/$name" --chromium "$CHROMIUM_PATH" || exit 1
done
node "$cases/measure.mjs" "$out"/*/*.excalidraw
```

The [measurement script](../assets/common-cases/measure.mjs) reads the bound card rectangles and the painted arrow geometry from each exported scene. For each relation it reports the actual endpoint sides and fractions, centerline length in canvas units and unrelated card interiors entered. It also lists pairs whose centerlines touch or cross. In the two passage examples the single contact is a transverse crossing.
