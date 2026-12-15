---
title: "Linear process"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Who handles an item at each stage and what do they hand over? Linear or staged handoff with a named payload."
---

# Linear process

[Diagram examples](../README.md)

Who handles an item at each stage and what do they hand over? Linear or staged handoff with a named payload.

| PlantUML | JavaScript |
| --- | --- |
| ![Linear process from PlantUML](../../../skills/locus-draw/assets/types/linear-process/plantuml.png) | ![Linear process from JavaScript](../../../skills/locus-draw/assets/types/linear-process/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/linear-process/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/linear-process/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/linear-process/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-linear-process.md) | [Source](../../../skills/locus-draw/assets/types/linear-process/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/linear-process/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/linear-process/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-linear-process.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-linear-process.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/linear-process/plantuml.puml" \
  --out-dir out/linear-process-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read [`plantuml.puml`](../../../skills/locus-draw/assets/types/linear-process/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1–3 | Opens the diagram, gives the badge-registration path a title, and makes the reading axis left to right. |
| 5–8 | Removes shadows and sets the common font, size, and arrow color. |
| 9–14 | Sets default card fill, border, text and rounded corners. |
| 16 | Declares the arrival event. A literal `\n` wraps the caption while `arrival` stays the alias. |
| 17 | Records the visitor name. |
| 18 | Allocates the badge as a distinct action. |
| 19 | Registers the allocated badge number. |
| 20 | Gives the handover result a different fill while preserving its shape. |
| 22 | Connects arrival to the first action. |
| 23 | Continues from recording to allocation. |
| 24 | Continues from allocation to number registration. |
| 25 | Ends at handover after registration. |
| 26 | Closes the diagram. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-linear-process.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/linear-process/draw-code.mjs" linear-process-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/linear-process/draw-code.mjs) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports scene composition, route helpers, and the geometry and binding checks. |
| 3–9 | Selects the output, repeatable seed, palette, and horizontal spacing on a common centerline. |
| 11 | Writes the badge-registration title. |
| 13–18 | Declares the arrival followed by recording the name, allocating a badge, registering its number, and handing it over. |
| 19–22 | Maps array order to grid columns and computes centered frame bounds from the per-action width. |
| 23–29 | Uses an oval for arrival and emphasizes the result. Gives every frame a stable ID and clean strokes. |
| 30–36 | Places a centered label in each frame with room for its explicit line break. |
| 37–39 | Groups the label with its frame and uses that frame for connector binding. |
| 41–42 | Walks the actions after the first and finds each previous action. |
| 43–49 | Joins the previous card's right port to the current card's left port with a straight bound arrow. |
| 50–52 | Sets a clean line and records the edge's checked geometry. |
| 53–55 | Checks the route and card fit, validates bindings, and saves the scene. |
