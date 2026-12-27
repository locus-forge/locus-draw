---
title: "C4 Component"
type: guide
status: active
updated: "2026-12-27T22:30:06Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=44"
description: "Which components handle the request inside the container, and which calls cross its boundary?"
---

# C4 Component

[Diagram examples](../README.md)

Which components handle the request inside the container, and which calls cross its boundary?

Follow the message from Job Input down to Delivery Adapter. All three
components share one rectangle size within each drawing. The call to the
external SMS Gateway crosses both boundaries. Its destination has a separate
role and can be smaller.

| PlantUML | JavaScript |
| --- | --- |
| ![C4 Component from PlantUML](../../../skills/locus-draw/assets/types/c4-component/plantuml.png) | ![C4 Component from JavaScript](../../../skills/locus-draw/assets/types/c4-component/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/c4-component/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/c4-component/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/c4-component/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-c4-component.md) | [Source](../../../skills/locus-draw/assets/types/c4-component/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/c4-component/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/c4-component/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-c4-component.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-c4-component.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/c4-component/plantuml.puml" \
  --out-dir out/c4-component-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read [`plantuml.puml`](../../../skills/locus-draw/assets/types/c4-component/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1–2 | Open the diagram and load the C4 component library. |
| 4–7 | Title the diagram, turn off shadows and distinguish the external system and the arrows. |
| 9–13 | Set one minimum width for components. The three short descriptions each fit on one line, so the frames also have the same height. |
| 15–21 | Nest the worker inside the system and name the three responsibilities in delivery order. Leave the technology slot empty so the descriptions occupy the fourth argument. |
| 22 | Place the external SMS Gateway outside the worker and the system. |
| 24–26 | Pass the message down the chain. Wrap the middle label inside the worker and mark only the external call with HTTPS. |
| 27 | Close the diagram. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-c4-component.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/c4-component/draw-code.mjs" c4-component-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/c4-component/draw-code.mjs) alongside the table. The script composes native shapes and text manually.

| Lines | What they do |
| --- | --- |
| 1–8 | Seed the scene, choose one component size and center editable text in its allocated width. |
| 10–19 | Name the enclosing system and nest the worker container inside it. Use dashed boundaries and a centered scope label for each. |
| 21–38 | Use the light C4 component palette for the worker internals. Give the external system a slate frame and white text. Bind arrows to each movable group’s frame. |
| 40–46 | Position each component below the previous one. Size the boundaries around the path and place the gateway beyond both. |
| 48–57 | Bind each arrow from bottom to top with a solid triangular tip. Place its label beside the line and clear of the boundaries. |
| 59–63 | Preserve the full action labels and attach HTTPS only to the external call. |
| 65–67 | Check the card and connector geometry, validate the native arrow bindings and save the editable scene. |
