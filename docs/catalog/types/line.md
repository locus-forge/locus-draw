---
title: "Line chart"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "How did two queues change over unequal day intervals, including a missing reading? Uneven time intervals and a visible gap."
---

# Line chart

[Diagram examples](../README.md)

How did two queues change over unequal day intervals, including a missing reading? Uneven time intervals and a visible gap.

| PlantUML | JavaScript |
| --- | --- |
| ![Line chart from PlantUML](../../../skills/locus-draw/assets/types/line/plantuml.png) | ![Line chart from JavaScript](../../../skills/locus-draw/assets/types/line/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/line/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/line/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/line/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-line.md) | [Source](../../../skills/locus-draw/assets/types/line/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/line/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/line/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-line.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-line.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/line/plantuml.puml" \
  --out-dir out/line-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read the [complete source](../../../skills/locus-draw/assets/types/line/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the chart source. |
| 2–4 | Put elapsed days on a numeric axis and keep the count axis horizontal in the heading. |
| 5–6 | Draw the first series only over observed intervals. Split at the missing reading on day five. |
| 7 | Use a second color for the continuous comparison series. |
| 8 | Map each color to its queue and explain why the blue line breaks. |
| 9 | Close the source. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-line.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/line/draw-code.mjs" line.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/line/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–8 | Place short relation or scope labels outside the cards. |
| 10–18 | Scale calendar gaps proportionally and mark the range of open ticket counts. |
| 20–28 | Break the Billing line across the missing observation on day 5. Keep Support continuous. |
| 30 | Write the editable scene to the requested path. |
