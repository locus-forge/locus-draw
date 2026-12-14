---
title: "Org chart"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Who manages the support teams, and where should an incident be escalated? Direct reports and a separate escalation link."
---

# Org chart

[Diagram examples](../README.md)

Who manages the support teams, and where should an incident be escalated? Direct reports and a separate escalation link.

| PlantUML | JavaScript |
| --- | --- |
| ![Org chart from PlantUML](../../../skills/locus-draw/assets/types/org-chart/plantuml.png) | ![Org chart from JavaScript](../../../skills/locus-draw/assets/types/org-chart/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/org-chart/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/org-chart/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/org-chart/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-org-chart.md) | [Source](../../../skills/locus-draw/assets/types/org-chart/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/org-chart/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/org-chart/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-org-chart.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-org-chart.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/org-chart/plantuml.puml" \
  --out-dir out/org-chart-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read the [complete source](../../../skills/locus-draw/assets/types/org-chart/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the UML source. |
| 2 | Set the direction of formal reporting. |
| 3–5 | Name the director and two reporting teams. |
| 6–7 | Use solid links for direct reports. |
| 8 | A distinct horizontal dashed arrow routes incidents between teams. |
| 9 | Close the source. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-org-chart.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/org-chart/draw-code.mjs" org-chart.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/org-chart/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–14 | Center the lines in a colored frame. Group each label with its frame and use the frame as the binding target. |
| 16–20 | Bind both ends of each connection. Allow individual links to override sides, color or dash style. |
| 22–24 | Place short relation or scope labels outside the cards. |
| 26–28 | Place the director above the two reporting teams. |
| 30–33 | Use plain reporting lines and a separate dashed arrow for escalation. |
| 35 | Write the editable scene to the requested path. |
