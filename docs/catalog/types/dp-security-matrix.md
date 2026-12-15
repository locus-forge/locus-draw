---
title: "DP security matrix"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Which role may access each component and where is a rule missing? Allow, deny and missing policy entries."
---

# DP security matrix

[Diagram examples](../README.md)

Which role may access each component and where is a rule missing? Allow, deny and missing policy entries.

| PlantUML | JavaScript |
| --- | --- |
| ![DP security matrix from PlantUML](../../../skills/locus-draw/assets/types/dp-security-matrix/plantuml.png) | ![DP security matrix from JavaScript](../../../skills/locus-draw/assets/types/dp-security-matrix/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/dp-security-matrix/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/dp-security-matrix/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/dp-security-matrix/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-dp-security-matrix.md) | [Source](../../../skills/locus-draw/assets/types/dp-security-matrix/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/dp-security-matrix/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/dp-security-matrix/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-dp-security-matrix.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-dp-security-matrix.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/dp-security-matrix/plantuml.puml" \
  --out-dir out/dp-security-matrix-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read the [complete source](../../../skills/locus-draw/assets/types/dp-security-matrix/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the Salt source. |
| 2–3 | Use labeled rows and columns to preserve both dimensions of each policy decision. |
| 4 | Put component names across the top. |
| 5–6 | Use explicit text for allow, deny and missing rules so color is redundant. |
| 7 | Close the access table. |
| 8 | Close the source. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-dp-security-matrix.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/dp-security-matrix/draw-code.mjs" dp-security-matrix.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/dp-security-matrix/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–10 | Declare one explicit denial, two grants and one absent rule. |
| 12–24 | Map rows and columns to a regular grid. Center each value and group it with its background so cells remain editable. |
| 26 | Write the editable scene to the requested path. |
