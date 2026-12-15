---
title: "ER / data model"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "What identifies an entity and how many related records may it have? Primary and foreign keys with optional one-to-many cardinality."
---

# ER / data model

[Diagram examples](../README.md)

What identifies an entity and how many related records may it have? Primary and foreign keys with optional one-to-many cardinality.

| PlantUML | JavaScript |
| --- | --- |
| ![ER / data model from PlantUML](../../../skills/locus-draw/assets/types/entity-relationship/plantuml.png) | ![ER / data model from JavaScript](../../../skills/locus-draw/assets/types/entity-relationship/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/entity-relationship/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/entity-relationship/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/entity-relationship/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-entity-relationship.md) | [Source](../../../skills/locus-draw/assets/types/entity-relationship/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/entity-relationship/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/entity-relationship/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-entity-relationship.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-entity-relationship.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/entity-relationship/plantuml.puml" \
  --out-dir out/entity-relationship-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read [`plantuml.puml`](../../../skills/locus-draw/assets/types/entity-relationship/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1–5 | Opens and titles the diagram, puts entities left to right and leaves more space for the relation label. |
| 7–11 | Declares Member with one primary key and a required name. The separator divides the key from other fields. |
| 12–17 | Declares Loan with its own primary key, a foreign key to Member and a due date. An asterisk marks each required field. |
| 19–20 | Reads as exactly one Member per Loan and zero or more Loans per Member, then closes the diagram. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-entity-relationship.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/entity-relationship/draw-code.mjs" entity-relationship-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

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
