---
title: Roadmap tree
type: guide
status: active
updated: "2026-12-19T19:58:40Z"
source_commit: "133065359008"
update_event: "created"
context: "changes=L files=14"
description: "Explore on-call skills from a central topic in a two-sided roadmap tree."
---

# Roadmap tree

[Diagram examples](../README.md)

Start at **On-call skills**. Follow **Investigation** to the left to find
what to check. Follow **Response** to the right to find what to do.
The curves group skills by topic. They imply no incident timeline.

Use PlantUML to choose the side of each branch. Use JavaScript to balance
changing branches automatically and keep the connections attached when
you move nodes in Excalidraw. Both versions show the same 47 labels.

| PlantUML | JavaScript |
| --- | --- |
| ![Roadmap tree from PlantUML](../../../skills/locus-draw/assets/types/roadmap-tree/plantuml.png) | ![Roadmap tree from JavaScript](../../../skills/locus-draw/assets/types/roadmap-tree/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/roadmap-tree/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/roadmap-tree/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/roadmap-tree/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-roadmap-tree.md) | [Source](../../../skills/locus-draw/assets/types/roadmap-tree/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/roadmap-tree/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/roadmap-tree/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-roadmap-tree.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-roadmap-tree.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/roadmap-tree/plantuml.puml" \
  --out-dir out/roadmap-tree-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read [`plantuml.puml`](../../../skills/locus-draw/assets/types/roadmap-tree/plantuml.puml)
from the center out. Each extra star adds one level. The underscore removes
the frame from that label.

| Lines | What they do |
| --- | --- |
| 1–3 | Start a mind map and set the typeface and size. |
| 4–15 | Set text and line colors and round the three visible frames. |
| 17–18 | Frame the root and start the right-hand Response branch. |
| 19–22 | Group three tasks under Coordination. |
| 23–28 | Show two ways to reduce load one level deeper than the other mitigation options. |
| 29–40 | Group the remaining work under Updates, Recovery and Follow-up. |
| 42–43 | Switch to the left and frame Investigation at the same depth as Response. |
| 44–55 | Give Triage, Metrics and Logs three tasks each. |
| 56–61 | Nest Query latency and Cache misses under Check dependencies in Traces. |
| 62–66 | Add the Changes group and end the map. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-roadmap-tree.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/roadmap-tree/draw-code.mjs" roadmap-tree-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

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
