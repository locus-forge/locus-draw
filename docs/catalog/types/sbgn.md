---
title: "SBGN"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Which pool is consumed, what is produced, and which factor modulates this step? Process-description fragment with three arc roles."
---

# SBGN

[Diagram examples](../README.md)

Which pool is consumed, what is produced, and which factor modulates this step? Process-description fragment with three arc roles.

| PlantUML | JavaScript |
| --- | --- |
| ![SBGN from PlantUML](../../../skills/locus-draw/assets/types/sbgn/plantuml.png) | ![SBGN from JavaScript](../../../skills/locus-draw/assets/types/sbgn/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/sbgn/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/sbgn/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/sbgn/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-sbgn.md) | [Source](../../../skills/locus-draw/assets/types/sbgn/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/sbgn/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/sbgn/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-sbgn.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-sbgn.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/sbgn/plantuml.puml" \
  --out-dir out/sbgn-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read the [complete source](../../../skills/locus-draw/assets/types/sbgn/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the Graphviz DOT source. |
| 2–5 | Use a left-to-right process-description fragment inside one compartment. |
| 6–8 | Give abstract species rounded glyphs and the process a small square. |
| 9–11 | The process consumes A and produces B. The open diamond marks modulation. |
| 12–13 | Close the compartment and graph. |
| 14 | Close the source. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-sbgn.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/sbgn/draw-code.mjs" sbgn.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/sbgn/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–14 | Center the lines in a colored frame. Group each label with its frame and use the frame as the binding target. |
| 16–20 | Bind both ends of each connection. Allow individual links to override sides, color or dash style. |
| 22–24 | Place short relation or scope labels outside the cards. |
| 26 | Draw the enclosing region first so its contents and edges remain visible. |
| 28–31 | Keep the process square between abstract pools and put the modulator above it. |
| 33–38 | Show three different arc roles with a plain end, a filled triangle and an open diamond. |
| 40 | Write the editable scene to the requested path. |
