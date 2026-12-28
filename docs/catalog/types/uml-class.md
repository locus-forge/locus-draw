---
title: "UML class"
type: guide
status: active
updated: "2026-12-27T21:54:17Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "How do attributes, operations, ownership and inheritance differ? Class compartments, multiplicities and six relationship kinds."
---

# UML class

[Diagram examples](../README.md)

How do attributes, operations, ownership and inheritance differ? Class compartments, multiplicities and six relationship kinds.

![UML class](../../../skills/locus-draw/assets/types/uml-class/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/uml-class/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/uml-class/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/uml-class/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-uml-class.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/uml-class/draw-code.mjs" uml-class.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/uml-class/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–14 | Center the lines in a colored frame. Group each label with its frame and use the frame as the binding target. |
| 16–20 | Bind both ends of each connection. Allow individual links to override sides, color or dash style. |
| 22–24 | Place short relation or scope labels outside the cards. |
| 26–32 | Keep visibility markers and methods on their owning types. Separate the interface, superclass and subclass vertically. |
| 34–47 | Use triangles for inheritance and realization, diamonds for composition and aggregation, and preserve association multiplicities. Route the catalog edge outside the member row. |
| 49 | Write the editable scene to the requested path. |
