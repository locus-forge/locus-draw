---
title: Roadmap tree
type: guide
status: active
updated: "2026-12-27T21:54:16Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Explore on-call skills from a central topic in a two-sided roadmap tree."
---

# Roadmap tree

[Diagram examples](../README.md)

Start at **On-call skills**. Follow **Investigation** to the left to find
what to check. Follow **Response** to the right to find what to do.
The curves group skills by topic. They imply no incident timeline.

`layout.roadmapTree` balances the branches as the 47 labels change.
The connections stay attached when you move nodes in Excalidraw.

![Roadmap tree](../../../skills/locus-draw/assets/types/roadmap-tree/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/roadmap-tree/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/roadmap-tree/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/roadmap-tree/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-roadmap-tree.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/roadmap-tree/draw-code.mjs" roadmap-tree-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/roadmap-tree/draw-code.mjs).
To add a skill, add a child to its parent and rerun the script.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable scene and a helper that gives each node an ID, title and children. |
| 6–18 | Start Investigation with Triage, Metrics and Logs. |
| 19–24 | Keep both dependency checks under their shared parent in Traces. |
| 25–28 | Finish Investigation with the three checks for recent changes. |
| 30–34 | Start Response with the three coordination tasks. |
| 35–40 | Place two ways to reduce load under Mitigation, alongside rollback and failover. |
| 41–52 | Complete Response with Updates, Recovery and Follow-up. |
| 54–56 | Give the two branches one root, compute both sides with `layout.roadmapTree` and write the editable scene. |
