---
title: "Dependency graph"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Which libraries share a dependency and where is the build cycle? Directed graph with fan-in and a cycle."
---

# Dependency graph

[Diagram examples](../README.md)

Which libraries share a dependency and where is the build cycle? Directed graph with fan-in and a cycle.

| PlantUML | JavaScript |
| --- | --- |
| ![Dependency graph from PlantUML](../../../skills/locus-draw/assets/types/dependency/plantuml.png) | ![Dependency graph from JavaScript](../../../skills/locus-draw/assets/types/dependency/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/dependency/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/dependency/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/dependency/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-dependency.md) | [Source](../../../skills/locus-draw/assets/types/dependency/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/dependency/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/dependency/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-dependency.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-dependency.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/dependency/plantuml.puml" \
  --out-dir out/dependency-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read the [complete source](../../../skills/locus-draw/assets/types/dependency/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the UML source. |
| 2 | Order the build graph left to right. |
| 3–6 | Declare each independently editable module once. |
| 7–8 | Point from dependent to dependency; both clients use Parser. |
| 9–10 | These opposing dependencies form a real cycle. |
| 11 | Close the source. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-dependency.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/dependency/draw-code.mjs" dependency.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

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
