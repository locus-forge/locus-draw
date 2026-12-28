---
title: "Requirement traceability"
type: guide
status: active
updated: "2026-12-27T21:54:16Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Which requirements have implementation and verification evidence? One verified requirement and one coverage gap."
---

# Requirement traceability

[Diagram examples](../README.md)

Which requirements have implementation and verification evidence? One verified requirement and one coverage gap.

![Requirement traceability](../../../skills/locus-draw/assets/types/requirement-traceability/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/requirement-traceability/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/requirement-traceability/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/requirement-traceability/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-requirement-traceability.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/requirement-traceability/draw-code.mjs" requirement-traceability.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/requirement-traceability/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–14 | Center the lines in a colored frame. Group each label with its frame and use the frame as the binding target. |
| 16–20 | Bind both ends of each connection. Allow individual links to override sides, color or dash style. |
| 22–24 | Place short relation or scope labels outside the cards. |
| 26–30 | Keep the verified requirement separate from the requirement with missing evidence. |
| 32–37 | Trace implementation and verification in order and use a dashed link to mark the gap. |
| 39 | Write the editable scene to the requested path. |
