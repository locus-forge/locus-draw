---
title: "Service blueprint"
type: guide
status: active
updated: "2026-12-15T23:00:38Z"
source_commit: "b2d3b871389a"
update_event: "user_request"
context: "changes=L files=26"
description: "What does a customer see during booking and which hidden work supplies the result? One visible-to-hidden boundary and handoff."
---

# Service blueprint

[Diagram examples](../README.md)

What does a customer see during booking and which hidden work supplies the result? One visible-to-hidden boundary and handoff.

| PlantUML | JavaScript |
| --- | --- |
| ![Service blueprint from PlantUML](../../../skills/locus-draw/assets/types/service-blueprint/plantuml.png) | ![Service blueprint from JavaScript](../../../skills/locus-draw/assets/types/service-blueprint/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/service-blueprint/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/service-blueprint/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/service-blueprint/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-service-blueprint.md) | [Source](../../../skills/locus-draw/assets/types/service-blueprint/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/service-blueprint/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/service-blueprint/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-service-blueprint.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-service-blueprint.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/service-blueprint/plantuml.puml" \
  --out-dir out/service-blueprint-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read the [complete source](../../../skills/locus-draw/assets/types/service-blueprint/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the Graphviz DOT source. |
| 2–5 | Build one stage grid and leave room outside it for a handoff. |
| 6 | Define the shared request and confirmation stages. |
| 7–8 | Align the customer and visible service actions. Name the last frontstage cell as a port. |
| 9 | The full-width band marks the boundary between visible and hidden service actions. |
| 10–12 | Keep backstage and support actions aligned; name the created reference as a second port. |
| 13–14 | Route the confirmation reference around the outer edge from the hidden service to its visible consumer. |
| 15 | Close the source. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-service-blueprint.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/service-blueprint/draw-code.mjs" service-blueprint.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/service-blueprint/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–13 | Order the layers around the line of visibility and keep requests separate from confirmations. |
| 15–26 | Map rows and columns to a regular grid. Center each value and group it with its background so cells remain editable. |
| 28–29 | Connect the right edges of the two cells. The arrow travels up the outside of the table and points into Show reference. |
| 31 | Write the editable scene to the requested path. |
