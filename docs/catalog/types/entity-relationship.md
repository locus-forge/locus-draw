---
title: "ER / data model"
type: guide
status: active
updated: "2026-12-27T21:54:14Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "What identifies an entity and how many related records may it have? Primary and foreign keys with optional one-to-many cardinality."
---

# ER / data model

[Diagram examples](../README.md)

What identifies an entity and how many related records may it have? Primary and foreign keys with optional one-to-many cardinality.

![ER / data model](../../../skills/locus-draw/assets/types/entity-relationship/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/entity-relationship/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/entity-relationship/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/entity-relationship/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-entity-relationship.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/entity-relationship/draw-code.mjs" entity-relationship-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/entity-relationship/draw-code.mjs) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports Scene for manual placement. |
| 3–8 | Sets the white canvas, common entity dimensions, colors and title. |
| 10–15 | Creates an entity frame, title and divider. The frame grows with the number of fields. |
| 16–20 | Writes the fields in order and groups them with their frame and title. |
| 22–25 | Places Member and Loan. Labels PK and FK identify keys and an asterisk marks each required field. |
| 27–28 | Draws the association without a direction arrow. |
| 29–32 | Labels the association and its end cardinalities, then saves the scene. |
