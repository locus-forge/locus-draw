---
title: "Layer stack"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Which layer owns each component and which calls cross those layers? Three abstraction levels."
---

# Layer stack

[Diagram examples](../README.md)

Which layer owns each component and which calls cross those layers? Three abstraction levels.

| PlantUML | JavaScript |
| --- | --- |
| ![Layer stack from PlantUML](../../../skills/locus-draw/assets/types/layers/plantuml.png) | ![Layer stack from JavaScript](../../../skills/locus-draw/assets/types/layers/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/layers/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/layers/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/layers/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-layers.md) | [Source](../../../skills/locus-draw/assets/types/layers/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/layers/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/layers/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-layers.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-layers.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/layers/plantuml.puml" \
  --out-dir out/layers-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read the [complete source](../../../skills/locus-draw/assets/types/layers/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the UML source. |
| 2 | Lay the runtime stack out from top to bottom. |
| 3–8 | Place the UI and request handler in their respective layers. |
| 9–11 | Put the index behind its persistence boundary. |
| 12–13 | Name the contract at each layer crossing. |
| 14 | Close the source. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-layers.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/layers/draw-code.mjs" layers.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/layers/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–14 | Center the lines in a colored frame. Group each label with its frame and use the frame as the binding target. |
| 16–20 | Bind both ends of each connection. Allow individual links to override sides, color or dash style. |
| 22–24 | Place short relation or scope labels outside the cards. |
| 26–28 | Stack the three layers in request order and show the component responsible at each level. |
| 30–33 | Attach calls down the central axis and place their actions beside it. |
| 35 | Write the editable scene to the requested path. |
