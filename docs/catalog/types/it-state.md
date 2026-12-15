---
title: "IT current-state"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Which team still owns a live legacy service, and what shared dependency would a migration affect? A live estate shared across two owners."
---

# IT current-state

[Diagram examples](../README.md)

Which team still owns a live legacy service, and what shared dependency would a migration affect? A live estate shared across two owners.

| PlantUML | JavaScript |
| --- | --- |
| ![IT current-state from PlantUML](../../../skills/locus-draw/assets/types/it-state/plantuml.png) | ![IT current-state from JavaScript](../../../skills/locus-draw/assets/types/it-state/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/it-state/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/it-state/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/it-state/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-it-state.md) | [Source](../../../skills/locus-draw/assets/types/it-state/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/it-state/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/it-state/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-it-state.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-it-state.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/it-state/plantuml.puml" \
  --out-dir out/it-state-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read the [complete source](../../../skills/locus-draw/assets/types/it-state/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the UML source. |
| 2 | Arrange the existing landscape from left to right. |
| 3–5 | Name the owning team and mark its production dependency as still active. |
| 6–8 | Identify the second team and the job it operates. |
| 9–11 | Draw the shared dependency once and label both existing interfaces. |
| 12 | Close the source. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-it-state.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/it-state/draw-code.mjs" it-state.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/it-state/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–14 | Center the lines in a colored frame. Group each label with its frame and use the frame as the binding target. |
| 16–20 | Bind both ends of each connection. Allow individual links to override sides, color or dash style. |
| 22–24 | Place short relation or scope labels outside the cards. |
| 26–28 | Put each active owner with its job and keep the shared warehouse separate. |
| 30–33 | Route both loads to the warehouse and label their different schedules. |
| 35 | Write the editable scene to the requested path. |
