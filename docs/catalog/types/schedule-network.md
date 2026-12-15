---
title: "Schedule network"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Which dependency path sets the finish time and how much slack remains? Two paths with stated durations and slack."
---

# Schedule network

[Diagram examples](../README.md)

Which dependency path sets the finish time and how much slack remains? Two paths with stated durations and slack.

| PlantUML | JavaScript |
| --- | --- |
| ![Schedule network from PlantUML](../../../skills/locus-draw/assets/types/schedule-network/plantuml.png) | ![Schedule network from JavaScript](../../../skills/locus-draw/assets/types/schedule-network/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/schedule-network/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/schedule-network/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/schedule-network/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-schedule-network.md) | [Source](../../../skills/locus-draw/assets/types/schedule-network/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/schedule-network/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/schedule-network/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-schedule-network.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-schedule-network.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/schedule-network/plantuml.puml" \
  --out-dir out/schedule-network-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read the [complete source](../../../skills/locus-draw/assets/types/schedule-network/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the UML source. |
| 2 | Read the network from the start milestone to completion. |
| 3–7 | Declare durations for both parallel paths and the shared final activity. |
| 8–10 | Highlight the controlling path: four days plus one equals five. |
| 11–16 | Copy can finish two days later without delaying verification. |
| 17 | Close the source. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-schedule-network.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/schedule-network/draw-code.mjs" schedule-network.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/schedule-network/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–14 | Center the lines in a colored frame. Group each label with its frame and use the frame as the binding target. |
| 16–20 | Bind both ends of each connection. Allow individual links to override sides, color or dash style. |
| 22–24 | Place short relation or scope labels outside the cards. |
| 26–30 | Show the stated durations and slack for the two parallel tasks before verification. |
| 32–38 | Emphasize the five-day critical path and retain the three-day alternative. |
| 40 | Write the editable scene to the requested path. |
