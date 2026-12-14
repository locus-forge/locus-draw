---
title: "Venn"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Which items belong to one set, the other set, or both? Two sets with qualitative overlap."
---

# Venn

[Diagram examples](../README.md)

Which items belong to one set, the other set, or both? Two sets with qualitative overlap.

| PlantUML | JavaScript |
| --- | --- |
| ![Venn from PlantUML](../../../skills/locus-draw/assets/types/venn/plantuml.png) | ![Venn from JavaScript](../../../skills/locus-draw/assets/types/venn/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/venn/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/venn/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/venn/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-venn.md) | [Source](../../../skills/locus-draw/assets/types/venn/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/venn/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/venn/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-venn.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-venn.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/venn/plantuml.puml" \
  --out-dir out/venn-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

The line numbers refer to [plantuml.puml](../../../skills/locus-draw/assets/types/venn/plantuml.puml).

| Lines | What they do |
| --- | --- |
| 1–4 | Opens a DOT graph. The `neato` layout keeps the chosen positions and permits overlap. The graph title sits above the sets. |
| 5–7 | Creates equal circles 2.4 inches wide. The center positions are 1.24 inches apart. The last two hex digits set the opacity of each fill. |
| 9–12 | Switches to plain text and places the set names above the circles. The exclamation mark pins each position. |
| 13–15 | Places Build inside Engineering, Deploy in the common lens and Rollback inside Operations. |
| 16–17 | Closes the graph and PlantUML block. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-venn.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/venn/draw-code.mjs" venn.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/venn/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–8 | Place short relation or scope labels outside the cards. |
| 10–15 | Overlap two translucent circles so the shared region remains visible. |
| 17–21 | Place Deploy in the intersection, with Build and Rollback exclusive to their teams. Areas are qualitative. |
| 23 | Write the editable scene to the requested path. |
