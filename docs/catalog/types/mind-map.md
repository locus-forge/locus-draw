---
title: Mind map
type: guide
status: active
updated: "2026-12-25T23:01:01Z"
source_commit: "331de57a6bb7"
update_event: "created"
context: "changes=L files=21"
description: "Explore statistical tests in ML from left to right in a mind map with one branch port per parent."
---

# Mind map

[Diagram examples](../README.md)

Start at **Statistical tests in ML** and read to the right. All curves to
the children of a topic leave from one point just beyond its pill. Topics
without children have no such point. In an interactive HTML view, that
point can hold a button that folds the branch.

| JavaScript |
| --- |
| ![Mind map from JavaScript](../../../skills/locus-draw/assets/types/mind-map/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/mind-map/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/mind-map/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/mind-map/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-mind-map.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-mind-map.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/mind-map/draw-code.mjs" mind-map-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/mind-map/draw-code.mjs).
To add a subtopic, add a child to its parent and rerun the script.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable scene and a helper that gives each node an ID, title and children. |
| 6–12 | Start the root with two topics that each list two subtopics. |
| 13–14 | Add two topics without children. They show no branch port. |
| 15–17 | Compare ML models with two named tests. |
| 18–20 | Finish the root with three more topics without children. |
| 22–23 | Lay out the pills and curves with `layout.mindMap` and write the editable scene. |
