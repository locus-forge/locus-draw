---
title: "Dependency graph"
type: guide
status: active
updated: "2026-12-27T21:54:13Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Which libraries share a dependency and where is the build cycle? Directed graph with fan-in and a cycle."
---

# Dependency graph

[Diagram examples](../README.md)

Which libraries share a dependency and where is the build cycle? Directed graph with fan-in and a cycle.

![Dependency graph](../../../skills/locus-draw/assets/types/dependency/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/dependency/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/dependency/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/dependency/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-dependency.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/dependency/draw-code.mjs" dependency.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/dependency/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–14 | Center the lines in a colored frame. Group each label with its frame and use the frame as the binding target. |
| 16–20 | Bind both ends of each connection. Allow individual links to override sides, color or dash style. |
| 22–24 | Place short relation or scope labels outside the cards. |
| 26–29 | Keep App and Tests as independent callers of Parser. |
| 31–38 | Distinguish validation from the dashed return dependency that creates the cycle. |
| 40 | Write the editable scene to the requested path. |
