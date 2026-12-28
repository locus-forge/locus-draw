---
title: "Data flow"
type: guide
status: active
updated: "2026-12-27T21:54:13Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Where does each payload go, and which transfer bypasses storage? Labeled payloads with storage and a bypass."
---

# Data flow

[Diagram examples](../README.md)

Where does each payload go, and which transfer bypasses storage? Labeled payloads with storage and a bypass.

![Data flow](../../../skills/locus-draw/assets/types/data-flow/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/data-flow/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/data-flow/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/data-flow/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-data-flow.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/data-flow/draw-code.mjs" data-flow-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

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
