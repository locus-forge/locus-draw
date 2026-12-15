---
title: "Medallion"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "What quality and access rule applies at each data tier? Bronze, silver and gold with named permissions."
---

# Medallion

[Diagram examples](../README.md)

What quality and access rule applies at each data tier? Bronze, silver and gold with named permissions.

| PlantUML | JavaScript |
| --- | --- |
| ![Medallion from PlantUML](../../../skills/locus-draw/assets/types/medallion/plantuml.png) | ![Medallion from JavaScript](../../../skills/locus-draw/assets/types/medallion/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/medallion/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/medallion/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/medallion/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-medallion.md) | [Source](../../../skills/locus-draw/assets/types/medallion/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/medallion/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/medallion/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-medallion.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-medallion.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/medallion/plantuml.puml" \
  --out-dir out/medallion-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read the [complete source](../../../skills/locus-draw/assets/types/medallion/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the UML source. |
| 2 | Keep the storage tiers in data-flow order. |
| 3–5 | Make purpose and reader permissions explicit in the tier labels. |
| 6–7 | Give each transition the quality condition required before publication. |
| 8 | Close the source. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-medallion.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/medallion/draw-code.mjs" medallion.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/medallion/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–14 | Center the lines in a colored frame. Group each label with its frame and use the frame as the binding target. |
| 16–20 | Bind both ends of each connection. Allow individual links to override sides, color or dash style. |
| 22–24 | Place short relation or scope labels outside the cards. |
| 26–28 | Read each tier as a data product with its own access rule. |
| 30–33 | Use the two handoff labels as quality gates between tiers. |
| 35 | Write the editable scene to the requested path. |
