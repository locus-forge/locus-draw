---
title: "Git graph"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Which commits are the parents of a merge and which patch was copied? Merge parents and distinct cherry-pick provenance."
---

# Git graph

[Diagram examples](../README.md)

Which commits are the parents of a merge and which patch was copied? Merge parents and distinct cherry-pick provenance.

| PlantUML | JavaScript |
| --- | --- |
| ![Git graph from PlantUML](../../../skills/locus-draw/assets/types/git-graph/plantuml.png) | ![Git graph from JavaScript](../../../skills/locus-draw/assets/types/git-graph/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/git-graph/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/git-graph/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/git-graph/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-git-graph.md) | [Source](../../../skills/locus-draw/assets/types/git-graph/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/git-graph/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/git-graph/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-git-graph.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-git-graph.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/git-graph/plantuml.puml" \
  --out-dir out/git-graph-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read the [complete source](../../../skills/locus-draw/assets/types/git-graph/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the Graphviz DOT source. |
| 2–4 | Use a left-to-right commit graph with compact labeled nodes. |
| 5–6 | Record the common root, diverging feature, and both parents of the merge. |
| 7–8 | Create a maintenance branch commit and distinguish patch provenance from parentage. |
| 9–11 | Align commits at the branch point and close the graph. |
| 12 | Close the source. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-git-graph.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/git-graph/draw-code.mjs" git-graph.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/git-graph/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–14 | Center the lines in a colored frame. Group each label with its frame and use the frame as the binding target. |
| 16–20 | Bind both ends of each connection. Allow individual links to override sides, color or dash style. |
| 22–24 | Place short relation or scope labels outside the cards. |
| 26–30 | Place the two branches from A on separate rows and distinguish patch P from merge M. |
| 32–38 | Preserve both parents of M and the parent A of P. The dashed line carries only patch provenance. |
| 40 | Write the editable scene to the requested path. |
