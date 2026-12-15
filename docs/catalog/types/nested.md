---
title: "Nested"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Which team and system own each service, and where does a request leave that boundary? Two levels of containment."
---

# Nested

[Diagram examples](../README.md)

Which team and system own each service, and where does a request leave that boundary? Two levels of containment.

| PlantUML | JavaScript |
| --- | --- |
| ![Nested from PlantUML](../../../skills/locus-draw/assets/types/nested/plantuml.png) | ![Nested from JavaScript](../../../skills/locus-draw/assets/types/nested/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/nested/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/nested/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/nested/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-nested.md) | [Source](../../../skills/locus-draw/assets/types/nested/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/nested/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/nested/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-nested.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-nested.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/nested/plantuml.puml" \
  --out-dir out/nested-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read the [complete source](../../../skills/locus-draw/assets/types/nested/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the UML source. |
| 2 | Read outward from the checkout worker to the tax provider. |
| 3–7 | Put the worker inside Billing, itself inside Commerce. |
| 8–10 | Give the tax provider its own external boundary. |
| 11 | The request crosses both the billing and commerce boundaries. |
| 12 | Close the source. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-nested.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/nested/draw-code.mjs" nested-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/nested/draw-code.mjs) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports `Scene`, `SCENE_EPOCH`, native binding validation, and the `layout` helpers. |
| 3–5 | Creates a deterministic handwritten scene on a white canvas and sets text colors. |
| 7–8 | Places the title and subtitle above the ownership containers. |
| 10–28 | Defines `serviceCard`, grouping a crisp rounded frame with its centered label and exposing the frame as the native binding target. |
| 30–45 | Creates `Checkout worker` and wraps it in the inner `Billing` section with `group: false` so the service card stays directly selectable. |
| 47–61 | Wraps `Billing` inside the outer `Commerce` boundary; `layout.section` automatically updates nested child bounds as the outer container shifts into place. |
| 63–79 | Creates `Tax service` inside the external `Partner` boundary to the right of `Commerce`. |
| 81–83 | Aligns `Partner` vertically so the request line from `Checkout worker` to `Tax service` runs strictly horizontal. |
| 85–95 | Connects `Checkout worker` to `Tax service` across both boundaries with native bindings (`bindings: true`) and an inline `"tax quote"` label. |
| 97–98 | Validates all native Excalidraw arrow bindings and writes the editable scene. |
