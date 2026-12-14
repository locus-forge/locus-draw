---
title: "Steps"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "How does a new editor publish a verified change? Three numbered actions with icons."
---

# Steps

[Diagram examples](../README.md)

How does a new editor publish a verified change? Three numbered actions with icons.

| PlantUML | JavaScript |
| --- | --- |
| ![Steps from PlantUML](../../../skills/locus-draw/assets/types/steps/plantuml.png) | ![Steps from JavaScript](../../../skills/locus-draw/assets/types/steps/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/steps/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/steps/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/steps/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-steps.md) | [Source](../../../skills/locus-draw/assets/types/steps/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/steps/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/steps/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-steps.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-steps.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/steps/plantuml.puml" \
  --out-dir out/steps-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read the [complete source](../../../skills/locus-draw/assets/types/steps/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the UML source. |
| 2–3 | Lay the numbered cards out in reading order. |
| 4 | A file icon identifies the editable starting point. |
| 5–6 | The list icon identifies the review, and the check marks the delivery step. |
| 7–8 | Connect the three actions into one unbranched sequence. |
| 9 | Close the source. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-steps.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/steps/draw-code.mjs" steps.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/steps/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–14 | Center the lines in a colored frame. Group each label with its frame and use the frame as the binding target. |
| 16–20 | Bind both ends of each connection. Allow individual links to override sides, color or dash style. |
| 22–24 | Number the steps and keep each action together with its instruction. |
| 26–27 | Connect consecutive steps in reading order. |
| 29 | Write the editable scene to the requested path. |
