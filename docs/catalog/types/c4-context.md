---
title: "C4 Context"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Who uses the permit portal? Follow the visitor’s submission and both outgoing requests."
---

# C4 Context

[Diagram examples](../README.md)

Who uses the permit portal? Follow the visitor’s submission and both outgoing requests.

| PlantUML | JavaScript |
| --- | --- |
| ![C4 Context from PlantUML](../../../skills/locus-draw/assets/types/c4-context/plantuml.png) | ![C4 Context from JavaScript](../../../skills/locus-draw/assets/types/c4-context/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/c4-context/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/c4-context/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/c4-context/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-c4-context.md) | [Source](../../../skills/locus-draw/assets/types/c4-context/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/c4-context/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/c4-context/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-c4-context.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-c4-context.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/c4-context/plantuml.puml" \
  --out-dir out/c4-context-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read [`plantuml.puml`](../../../skills/locus-draw/assets/types/c4-context/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Opens a UML diagram. |
| 2 | Loads the standard C4 context macros for people, systems, and relations. |
| 4 | Names the service the view explains. |
| 5 | Sets the preferred left-to-right reading direction for the C4 layout. |
| 6 | Removes shadows so the transfer needs no shadow approximation. |
| 7 | Gives external systems a muted fill to distinguish them from the portal. |
| 8 | Overrides C4's default `#666666` gray relation labels with crisp black text and slate-gray arrows. |
| 10 | Declares the initiating human as the alias `visitor`. |
| 11 | Makes `portal` the focus and states its purpose in a short description. |
| 12 | Places Identity Registry outside the system in scope. |
| 13 | Places Mail Relay outside the same scope. |
| 15 | Draws the Visitor-to-Portal submission. |
| 16 | Draws the verification request from the Portal to Identity Registry. |
| 17 | Draws permit delivery from the Portal through Mail Relay. |
| 18 | Closes the diagram. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-c4-context.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/c4-context/draw-code.mjs" c4-context-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/c4-context/draw-code.mjs) alongside the table. The script composes native shapes and text manually.

| Lines | What they do |
| --- | --- |
| 1–7 | Seed the scene, choose the C4 connector ink and center each editable text line in its allocated width. |
| 9 | Center the title above the system and its collaborators. |
| 11–26 | Keep the C4 person glyph editable. Draw a white head and a closed shoulder silhouette against the dark person card. |
| 28–44 | Put the role above the name. Reserve vertical space for the person or the system responsibility. Keep each card movable with its label. |
| 46–50 | Align the visitor and portal, then put the two external systems above and below the main axis. The role colors match C4-PlantUML. |
| 52–63 | Bind the arrow to the two frames and use a solid triangular tip. Place each action above the midpoint of its sloping branch. |
| 65–69 | Keep the submission straight and separate the two requests at the portal’s right edge. |
| 71–73 | Check the card and connector geometry, validate the native arrow bindings and save the editable scene. |
