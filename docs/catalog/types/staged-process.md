---
title: "Staged process"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Who handles an item at each stage and what do they hand over? Linear or staged handoff with a named payload."
---

# Staged process

[Diagram examples](../README.md)

Who handles an item at each stage and what do they hand over? Linear or staged handoff with a named payload.

| PlantUML | JavaScript |
| --- | --- |
| ![Staged process from PlantUML](../../../skills/locus-draw/assets/types/staged-process/plantuml.png) | ![Staged process from JavaScript](../../../skills/locus-draw/assets/types/staged-process/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/staged-process/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/staged-process/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/staged-process/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-staged-process.md) | [Source](../../../skills/locus-draw/assets/types/staged-process/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/staged-process/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/staged-process/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-staged-process.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-staged-process.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/staged-process/plantuml.puml" \
  --out-dir out/staged-process-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read [`plantuml.puml`](../../../skills/locus-draw/assets/types/staged-process/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1–2 | Sends a directed DOT graph to Graphviz through PlantUML. |
| 3–7 | Left-aligns the title at the top, turns ranks into columns with `rankdir=LR`, shares ranks across clusters with `newrank`, and sets spline routing, spacing and canvas padding. |
| 8–12 | Gives every stage a compact rounded box with consistent typography. |
| 13–16 | Styles visible links and their arrows and labels. |
| 18–21 | Opens Intake's owner band and styles its title and outline. |
| 22–25 | Gives Intake the Receive and Register stages. Reserves five unused owner cells for alignment. |
| 26–29 | Opens Repair's band with the same visual treatment. |
| 30–36 | Reserves four empty cells and places Diagnose, Repair and Pack at stages three, four and six. |
| 37–40 | Opens Quality's band with the shared style. |
| 41–45 | Reserves empty cells and places Inspect in stage five and Release in stage seven. Their colors distinguish a decision and result. |
| 48–53 | Hides every placeholder so the empty matrix cells influence layout without adding activities. |
| 55–61 | Assigns a common rank to each column of three cells, one from each owner band. The seven statements define stages one through seven. |
| 63–69 | Invisible weighted edges order the columns separately in each lane. The last chain also orders lanes at the first rank. |
| 71–74 | Connects Receive to Register, hands the Return ticket to Diagnose, then goes through Repair to Inspect. |
| 75–76 | On Pass, proceeds to Pack and hands the packed item to Release. |
| 77–78 | On failure, routes back from Inspect to Diagnose using south ports. `constraint=false` keeps this return from reversing stage ranks. |
| 79–80 | Closes the DOT graph and the PlantUML block. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-staged-process.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/staged-process/draw-code.mjs" staged-process-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/staged-process/draw-code.mjs) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports the strict builder. |
| 3–5 | Starts with Receive and Register in the Intake lane. Array order defines stage order. |
| 6–7 | Assigns Diagnose and Repair to the repair team in the next two stages. |
| 8 | Adds Inspect as a decision owned by Quality. |
| 9–11 | Returns to the repair team for Pack, then to Quality for the final Release. |
| 13–17 | Selects the band template and title, hides its legend, and supplies a width budget that retains one seven-stage band. |
| 18–22 | Declares the three owner lanes. Their order governs the rows. |
| 23 | Derives a numbered stage and stable stage ID from each array row. |
| 24–26 | Gives each node its own ID, lane and stage. Uses `step` unless a node specifies another type. |
| 27–31 | Connects the intake stages, hands the Return ticket to Repair, and sends the repaired item to inspection. |
| 32 | Labels the forward path from Inspect to Pack with Pass. |
| 33 | Sends the packed item to Release. |
| 34–36 | Labels the failure path and marks it as `feedback` back to Diagnose. Closes the spec. |
| 38–41 | Builds with a repeatable seed, refuses to write a failed result, reports diagnostics, and writes the scene. |
