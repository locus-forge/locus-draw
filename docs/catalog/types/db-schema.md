---
title: "Database schema"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Which columns form a composite key and which foreign key points to the account? Composite key, foreign key and index annotations."
---

# Database schema

[Diagram examples](../README.md)

Which columns form a composite key and which foreign key points to the account? Composite key, foreign key and index annotations.

| PlantUML | JavaScript |
| --- | --- |
| ![Database schema from PlantUML](../../../skills/locus-draw/assets/types/db-schema/plantuml.png) | ![Database schema from JavaScript](../../../skills/locus-draw/assets/types/db-schema/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/db-schema/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/db-schema/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/db-schema/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-db-schema.md) | [Source](../../../skills/locus-draw/assets/types/db-schema/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/db-schema/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/db-schema/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-db-schema.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-db-schema.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/db-schema/plantuml.puml" \
  --out-dir out/db-schema-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read the [complete source](../../../skills/locus-draw/assets/types/db-schema/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the UML source. |
| 2–3 | Keep the parent table on the left. |
| 4–8 | Account exposes a primary key and a uniqueness constraint. |
| 9–15 | The two marked columns form one composite primary key. The account key is also a foreign key. |
| 16 | A purchase belongs to one account. State the exact join columns. |
| 17 | Close the source. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-db-schema.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/db-schema/draw-code.mjs" db-schema.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/db-schema/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–14 | Center the lines in a colored frame. Group each label with its frame and use the frame as the binding target. |
| 16–20 | Bind both ends of each connection. Allow individual links to override sides, color or dash style. |
| 22–24 | Place short relation or scope labels outside the cards. |
| 26–27 | List both parts of the purchase key and keep the index separate from the foreign key. |
| 29–33 | Show the account join and its one-to-many cardinality, allowing an empty purchase history. |
| 35 | Write the editable scene to the requested path. |
