---
title: "Loop"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "How does feedback from each release change the next hypothesis? One closed cycle and an evidence store."
---

# Loop

[Diagram examples](../README.md)

How does feedback from each release change the next hypothesis? One closed cycle and an evidence store.

| PlantUML | JavaScript |
| --- | --- |
| ![Loop from PlantUML](../../../skills/locus-draw/assets/types/loop/plantuml.png) | ![Loop from JavaScript](../../../skills/locus-draw/assets/types/loop/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/loop/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/loop/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/loop/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-loop.md) | [Source](../../../skills/locus-draw/assets/types/loop/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/loop/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/loop/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-loop.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-loop.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/loop/plantuml.puml" \
  --out-dir out/loop-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read the [complete source](../../../skills/locus-draw/assets/types/loop/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the UML source. |
| 2–5 | Name three stages and the store that accumulates observations. |
| 6–8 | Close the cycle by routing observations back to the next proposal. |
| 9–10 | Separate evidence accumulation from the sequence with a dashed arrow. |
| 11 | Close the source. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-loop.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/loop/draw-code.mjs" loop.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/loop/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–14 | Center the lines in a colored frame. Group each label with its frame and use the frame as the binding target. |
| 16–20 | Bind both ends of each connection. Allow individual links to override sides, color or dash style. |
| 22–24 | Place short relation or scope labels outside the cards. |
| 26–29 | Place the evidence log off the main three-step loop. |
| 31–40 | Close the feedback cycle and distinguish both evidence links with dashes. |
| 42 | Write the editable scene to the requested path. |
