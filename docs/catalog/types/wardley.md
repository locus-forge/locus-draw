---
title: "Wardley map"
type: guide
status: active
updated: "2026-12-27T21:54:17Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Where is each dependency on the value chain, and which capability is evolving? Four evolution stages and one planned move."
---

# Wardley map

[Diagram examples](../README.md)

Where is each dependency on the value chain, and which capability is evolving? Four evolution stages and one planned move.

![Wardley map](../../../skills/locus-draw/assets/types/wardley/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/wardley/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/wardley/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/wardley/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-wardley.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/wardley/draw-code.mjs" wardley.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/wardley/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–8 | Place short relation or scope labels outside the cards. |
| 10–18 | Divide the evolution axis into four stages. Place the most visible user need at the top. |
| 20–28 | Connect the four dependencies and distinguish the planned move of Ranking with a dashed arrow. Positions are qualitative. |
| 30 | Write the editable scene to the requested path. |
