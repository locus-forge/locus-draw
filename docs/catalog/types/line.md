---
title: "Line chart"
type: guide
status: active
updated: "2026-12-27T21:54:15Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "How did two queues change over unequal day intervals, including a missing reading? Uneven time intervals and a visible gap."
---

# Line chart

[Diagram examples](../README.md)

How did two queues change over unequal day intervals, including a missing reading? Uneven time intervals and a visible gap.

![Line chart](../../../skills/locus-draw/assets/types/line/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/line/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/line/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/line/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-line.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/line/draw-code.mjs" line.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/line/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–8 | Place short relation or scope labels outside the cards. |
| 10–18 | Scale calendar gaps proportionally and mark the range of open ticket counts. |
| 20–28 | Break the Billing line across the missing observation on day 5. Keep Support continuous. |
| 30 | Write the editable scene to the requested path. |
