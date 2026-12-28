---
title: "Unit Grid"
type: guide
status: active
updated: "2026-12-27T21:54:17Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "How much of one hundred audited tickets met their response target? One hundred equally sized units."
---

# Unit Grid

[Diagram examples](../README.md)

How much of one hundred audited tickets met their response target? One hundred equally sized units.

![Unit Grid](../../../skills/locus-draw/assets/types/unit-grid/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/unit-grid/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/unit-grid/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/unit-grid/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-unit-grid.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/unit-grid/draw-code.mjs" unit-grid.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/unit-grid/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–8 | Place short relation or scope labels outside the cards. |
| 10–13 | Round the observed share to a whole percent and show its denominator. |
| 15–20 | Fill ten cells per row in reading order. Each square represents one percentage point. |
| 22 | Write the editable scene to the requested path. |
