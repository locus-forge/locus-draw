---
title: "Data flow"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Where does each payload go, and which transfer bypasses storage? Labeled payloads with storage and a bypass."
---

# Data flow

[Diagram examples](../README.md)

Where does each payload go, and which transfer bypasses storage? Labeled payloads with storage and a bypass.

| PlantUML | JavaScript |
| --- | --- |
| ![Data flow from PlantUML](../../../skills/locus-draw/assets/types/data-flow/plantuml.png) | ![Data flow from JavaScript](../../../skills/locus-draw/assets/types/data-flow/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/data-flow/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/data-flow/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/data-flow/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-data-flow.md) | [Source](../../../skills/locus-draw/assets/types/data-flow/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/data-flow/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/data-flow/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-data-flow.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-data-flow.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/data-flow/plantuml.puml" \
  --out-dir out/data-flow-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read [`plantuml.puml`](../../../skills/locus-draw/assets/types/data-flow/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1–2 | Opens and titles the data flow. |
| 4–7 | Defines the shared flat appearance, font, and arrow color. |
| 8–13 | Gives source, transformation, and consumers a common rectangular style. |
| 14–18 | Gives the store its own fill and outline while keeping the same text color. |
| 20 | Declares Sensor Hub as the source. |
| 21 | Declares Normalizer and wraps its transformation below its name. |
| 22 | Uses `database` to show that calibrated readings persist in a store. |
| 23–24 | Defines the Dashboard and Alert Service as separate consumers. |
| 26 | Raw samples go from Sensor Hub to Normalizer. |
| 27 | Calibrated readings go from Normalizer to Reading Store. |
| 28 | The Dashboard reads stored readings from Reading Store. The arrow points in the direction the data travels. |
| 29 | Threshold events go directly from Normalizer to Alert Service. The upward direction puts this branch off the main chain. |
| 30 | Closes the diagram. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-data-flow.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/data-flow/draw-code.mjs" data-flow-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/data-flow/draw-code.mjs) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports scene, route, and verification APIs for manual composition. |
| 3–11 | Defines a repeatable white scene, text and role colors, grid spacing, and collections for cards and transfers. |
| 13 | Writes the air monitoring title. |
| 15–21 | Makes a fixed-height frame centered in its column and row. The optional colors distinguish different data roles. |
| 22–30 | Centers the name and, when supplied, adds a measured second line explaining the role. |
| 31–33 | Groups frame and text, binds to the frame, and registers the block and its bounds by ID. |
| 35–36 | Places the Sensor Hub and the calibrating Normalizer. |
| 37–39 | Names Reading Store as persistent storage and uses a separate border and fill for it. |
| 40–41 | Places Dashboard on the main row and offsets Alert Service by half a column on the next row. |
| 43–55 | Connects two cards by ID with bound endpoints, explicit payload labels, and caller-supplied ports, path and label width. Saves arrow points and label bounds for checks. |
| 57–59 | Sends Raw samples from Sensor Hub to Normalizer. |
| 60–62 | Sends Calibrated readings from Normalizer to Reading Store. |
| 63–65 | Labels Dashboard as the reader of stored readings. The arrow follows the data from Reading Store to Dashboard. |
| 66–68 | Routes Threshold events from Normalizer to Alert Service with an elbow. The branch never goes through the store. |
| 70–72 | Checks card and edge geometry and valid bindings, then writes to the passed or default path. |
