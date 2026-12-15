---
title: "Timeline"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Which releases share a date, and how long separates the next event? Calendar milestones, including simultaneous events."
---

# Timeline

[Diagram examples](../README.md)

Which releases share a date, and how long separates the next event? Calendar milestones, including simultaneous events.

| PlantUML | JavaScript |
| --- | --- |
| ![Timeline from PlantUML](../../../skills/locus-draw/assets/types/timeline/plantuml.png) | ![Timeline from JavaScript](../../../skills/locus-draw/assets/types/timeline/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/timeline/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/timeline/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/timeline/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-timeline.md) | [Source](../../../skills/locus-draw/assets/types/timeline/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/timeline/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/timeline/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-timeline.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-timeline.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/timeline/plantuml.puml" \
  --out-dir out/timeline-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read the [complete source](../../../skills/locus-draw/assets/types/timeline/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the Gantt source. |
| 2–3 | Anchor the timeline and daily scale in March. |
| 4–6 | Give two distinct events the same date, and a later event a different one. |
| 7 | Close the source. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-timeline.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/timeline/draw-code.mjs" timeline.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/timeline/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–8 | Use March 2 as the origin and scale distances in days, including the week between the two dates. |
| 10–18 | Place simultaneous events on opposite sides at the same date. Label every day and align the review with March 10. |
| 20 | Write the editable scene to the requested path. |
