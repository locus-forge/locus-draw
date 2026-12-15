---
title: "Gantt"
type: guide
status: active
updated: "2026-12-15T23:00:38Z"
source_commit: "b2d3b871389a"
update_event: "user_request"
context: "changes=L files=25"
description: "When does Review follow Draft, and on which date is Publish scheduled? Dated tasks, a dependency and a milestone."
---

# Gantt

[Diagram examples](../README.md)

When does Review follow Draft, and on which date is Publish scheduled? Dated tasks, a dependency and a milestone.

| PlantUML | JavaScript |
| --- | --- |
| ![Gantt from PlantUML](../../../skills/locus-draw/assets/types/gantt/plantuml.png) | ![Gantt from JavaScript](../../../skills/locus-draw/assets/types/gantt/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/gantt/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/gantt/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/gantt/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-gantt.md) | [Source](../../../skills/locus-draw/assets/types/gantt/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/gantt/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/gantt/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-gantt.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-gantt.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/gantt/plantuml.puml" \
  --out-dir out/gantt-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read [`plantuml.puml`](../../../skills/locus-draw/assets/types/gantt/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1–4 | Starts a native Gantt diagram titled Handbook release and sets the project start and daily scale. |
| 6–7 | Gives Draft and Review two days each. |
| 8 | Starts Review after Draft, which draws a dependency between the bars. |
| 9–10 | Places the independent Publish milestone on May 8 and closes the diagram. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-gantt.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/gantt/draw-code.mjs" gantt-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/gantt/draw-code.mjs) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports Scene for manual composition. |
| 3–12 | Sets the shared horizontal day scale and vertical row scale, then titles the chart. |
| 14–21 | Labels May 2026, lists the five dates and draws the column boundaries. |
| 22 | Leaves room for the rounded dependency and its arrowhead at the edge of each bar. |
| 23–25 | Defines two two-day tasks and starts Review on the day after Draft's last day. |
| 26–30 | Places each task title and scales the bar by duration, with a margin at both ends. |
| 31–34 | Draws the dependency at the boundary between Draft and Review. |
| 36–39 | Centers a diamond on May 8 in the Publish row and writes the scene. |
