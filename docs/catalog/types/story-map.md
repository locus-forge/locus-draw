---
title: "Story map"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Which stories complete the first release of a booking journey? Activities with a first-release cut."
---

# Story map

[Diagram examples](../README.md)

Which stories complete the first release of a booking journey? Activities with a first-release cut.

| PlantUML | JavaScript |
| --- | --- |
| ![Story map from PlantUML](../../../skills/locus-draw/assets/types/story-map/plantuml.png) | ![Story map from JavaScript](../../../skills/locus-draw/assets/types/story-map/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/story-map/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/story-map/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/story-map/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-story-map.md) | [Source](../../../skills/locus-draw/assets/types/story-map/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/story-map/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/story-map/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-story-map.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-story-map.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/story-map/plantuml.puml" \
  --out-dir out/story-map-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read the [complete source](../../../skills/locus-draw/assets/types/story-map/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the Salt source. |
| 2–3 | Divide the map into narrative steps and release rows. |
| 4 | Read the activities across the top. |
| 5 | A first-release slice includes a basic story for every activity. |
| 6–8 | Label the release cut and put later stories below it. |
| 9 | Close the source. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-story-map.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/story-map/draw-code.mjs" story-map.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/story-map/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–11 | Keep the first release above the highlighted cut and align deferred stories with their activities. |
| 13–24 | Map rows and columns to a regular grid. Center each value and group it with its background so cells remain editable. |
| 26 | Write the editable scene to the requested path. |
