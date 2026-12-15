---
title: "Architecture delta"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Which service and connection change when the indexer is replaced? Two snapshots with explicit stable keys and a change ledger."
---

# Architecture delta

[Diagram examples](../README.md)

Which service and connection change when the indexer is replaced? Two snapshots with explicit stable keys and a change ledger.

| PlantUML | JavaScript |
| --- | --- |
| ![Architecture delta from PlantUML](../../../skills/locus-draw/assets/types/architecture-delta/plantuml.png) | ![Architecture delta from JavaScript](../../../skills/locus-draw/assets/types/architecture-delta/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/architecture-delta/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/architecture-delta/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/architecture-delta/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-architecture-delta.md) | [Source](../../../skills/locus-draw/assets/types/architecture-delta/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/architecture-delta/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/architecture-delta/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-architecture-delta.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-architecture-delta.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/architecture-delta/plantuml.puml" \
  --out-dir out/architecture-delta-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read the [complete source](../../../skills/locus-draw/assets/types/architecture-delta/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the UML source. |
| 2–3 | Use paired snapshots of the same path. |
| 4–8 | In the first snapshot API submits work to the legacy indexer. |
| 9–13 | Repeat the stable API identity and show the new streaming destination. |
| 14–18 | Keep the snapshots ordered and spell out the three changes. |
| 19 | Close the source. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-architecture-delta.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/architecture-delta/draw-code.mjs" architecture-delta.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/architecture-delta/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–14 | Center the lines in a colored frame. Group each label with its frame and use the frame as the binding target. |
| 16–20 | Bind both ends of each connection. Allow individual links to override sides, color or dash style. |
| 22–24 | Place short relation or scope labels outside the cards. |
| 26–29 | Keep the API identity stable across the two snapshots and mark the retired and added targets. |
| 31–35 | Show the switch from batch to stream and summarize the changes below the snapshots. |
| 37 | Write the editable scene to the requested path. |
