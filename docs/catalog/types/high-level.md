---
title: "High-Level"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "How do orders move through a cluster from ingestion to a usable dataset? One data cluster and its boundary."
---

# High-Level

[Diagram examples](../README.md)

How do orders move through a cluster from ingestion to a usable dataset? One data cluster and its boundary.

| PlantUML | JavaScript |
| --- | --- |
| ![High-Level from PlantUML](../../../skills/locus-draw/assets/types/high-level/plantuml.png) | ![High-Level from JavaScript](../../../skills/locus-draw/assets/types/high-level/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/high-level/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/high-level/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/high-level/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-high-level.md) | [Source](../../../skills/locus-draw/assets/types/high-level/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/high-level/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/high-level/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-high-level.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-high-level.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/high-level/plantuml.puml" \
  --out-dir out/high-level-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read the [complete source](../../../skills/locus-draw/assets/types/high-level/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the UML source. |
| 2 | Follow the dataset from the producer to its consumer. |
| 3–4 | Keep the source and reader outside the cluster. |
| 5–8 | Name the execution and storage units inside the data cluster. |
| 9–11 | Show the dataset at each handoff. |
| 12 | Close the source. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-high-level.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/high-level/draw-code.mjs" high-level.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/high-level/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–14 | Center the lines in a colored frame. Group each label with its frame and use the frame as the binding target. |
| 16–20 | Bind both ends of each connection. Allow individual links to override sides, color or dash style. |
| 22–24 | Place short relation or scope labels outside the cards. |
| 26–27 | Draw the enclosing region first so its contents and edges remain visible. |
| 29–32 | Place the ingestion job and analytics store inside the data cluster. Keep the producer and reader outside. |
| 34–39 | Trace events through daily totals to the final sales report. |
| 41 | Write the editable scene to the requested path. |
