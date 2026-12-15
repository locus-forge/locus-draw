---
title: "C4 Component"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Which components handle the request inside the container, and which calls cross its boundary?"
---

# C4 Component

[Diagram examples](../README.md)

Which components handle the request inside the container, and which calls cross its boundary?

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
| 1–2 | Opens a UML diagram and loads C4's component library and boundary helpers. |
| 4–6 | Titles the delivery story, favors left-to-right reading, and disables shadows. |
| 7 | Gives outside systems a muted fill. |
| 8 | Overrides C4's default `#666666` gray relation labels with crisp black text and slate-gray arrows. |
| 10–11 | Opens the system boundary and nests the running worker inside it. |
| 12 | Names Job Input and gives it the ingress responsibility. An empty technology slot keeps the description in the fourth argument. |
| 13 | Gives Message Formatter the content preparation responsibility. |
| 14 | Gives Delivery Adapter the outbound responsibility. |
| 15–17 | Closes both boundaries before declaring the external SMS Gateway. |
| 19 | Routes the input message to the formatter. |
| 20 | Passes prepared content from the formatter to the adapter. |
| 21 | Crosses both boundaries from Delivery Adapter to SMS Gateway over HTTPS. |
| 22 | Closes the diagram. |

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
| 1–7 | Seed the scene, choose the C4 connector ink and center each editable text line in its allocated width. |
| 9–19 | Name the enclosing system and nest the worker container inside it. Use dashed boundaries and a centered scope label for each. |
| 21–38 | Use the light C4 component palette for the worker internals. Give the external system a slate frame and white text. Bind arrows to each movable group’s frame. |
| 40–44 | Place three components inside the worker. The gateway lies beyond both boundaries. |
| 46–57 | Bind the arrow to the two frames and use a solid triangular tip. Leave space for the boundary crossings before centering the final action and protocol. |
| 59–63 | Preserve the full action labels and attach HTTPS only to the external call. |
| 65–67 | Check the card and connector geometry, validate the native arrow bindings and save the editable scene. |
