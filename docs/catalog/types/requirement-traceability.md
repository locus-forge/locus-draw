---
title: "Requirement traceability"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Which requirements have implementation and verification evidence? One verified requirement and one coverage gap."
---

# Requirement traceability

[Diagram examples](../README.md)

Which requirements have implementation and verification evidence? One verified requirement and one coverage gap.

| PlantUML | JavaScript |
| --- | --- |
| ![Requirement traceability from PlantUML](../../../skills/locus-draw/assets/types/requirement-traceability/plantuml.png) | ![Requirement traceability from JavaScript](../../../skills/locus-draw/assets/types/requirement-traceability/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/requirement-traceability/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/requirement-traceability/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/requirement-traceability/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-requirement-traceability.md) | [Source](../../../skills/locus-draw/assets/types/requirement-traceability/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/requirement-traceability/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/requirement-traceability/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-requirement-traceability.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-requirement-traceability.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/requirement-traceability/plantuml.puml" \
  --out-dir out/requirement-traceability-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read the [complete source](../../../skills/locus-draw/assets/types/requirement-traceability/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the UML source. |
| 2 | Arrange requirements, decisions and tests in reading order. |
| 3–6 | List two stable requirement IDs and name the observed gap at its source. |
| 7–9 | Separate the design decision from its passing verification. |
| 10–12 | Trace the supported chain; a dashed link identifies missing evidence. |
| 13 | Close the source. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-requirement-traceability.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/requirement-traceability/draw-code.mjs" requirement-traceability.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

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
