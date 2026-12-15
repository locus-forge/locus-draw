---
title: "Fishbone"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Which groups of causes could explain slow check-in? Two cause groups for one observed effect."
---

# Fishbone

[Diagram examples](../README.md)

Which groups of causes could explain slow check-in? Two cause groups for one observed effect.

| PlantUML | JavaScript |
| --- | --- |
| ![Fishbone from PlantUML](../../../skills/locus-draw/assets/types/fishbone/plantuml.png) | ![Fishbone from JavaScript](../../../skills/locus-draw/assets/types/fishbone/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/fishbone/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/fishbone/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/fishbone/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-fishbone.md) | [Source](../../../skills/locus-draw/assets/types/fishbone/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/fishbone/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/fishbone/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-fishbone.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-fishbone.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/fishbone/plantuml.puml" \
  --out-dir out/fishbone-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read the [complete source](../../../skills/locus-draw/assets/types/fishbone/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the Graphviz DOT source. |
| 2–4 | Keep a horizontal spine, straight branches and simple text nodes. |
| 5–8 | The spine begins at a small point and ends at the boxed observed effect. |
| 9–11 | Place one labeled cause group above the spine and a second below it. |
| 12–13 | Both ribs meet the spine before the effect. |
| 14 | Close the source. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-fishbone.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/fishbone/draw-code.mjs" fishbone.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/fishbone/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–14 | Center the lines in a colored frame. Group each label with its frame and use the frame as the binding target. |
| 16–18 | Keep the two possible causes in distinct groups and place the effect at the right. |
| 20–22 | Join both ribs to the same point on the spine and direct the spine toward the observed effect. |
| 24 | Write the editable scene to the requested path. |
