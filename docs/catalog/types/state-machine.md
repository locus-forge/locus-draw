---
title: "State machine"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Which event and guard allow a transition? One guarded state machine."
---

# State machine

[Diagram examples](../README.md)

Which event and guard allow a transition? One guarded state machine.

| PlantUML | JavaScript |
| --- | --- |
| ![State machine from PlantUML](../../../skills/locus-draw/assets/types/state-machine/plantuml.png) | ![State machine from JavaScript](../../../skills/locus-draw/assets/types/state-machine/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/state-machine/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/state-machine/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/state-machine/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-state-machine.md) | [Source](../../../skills/locus-draw/assets/types/state-machine/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/state-machine/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/state-machine/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-state-machine.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-state-machine.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/state-machine/plantuml.puml" \
  --out-dir out/state-machine-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read [`plantuml.puml`](../../../skills/locus-draw/assets/types/state-machine/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1–3 | Opens and titles the diagram and hides empty state descriptions. |
| 4–6 | Declares Draft, In review and Published. The alias Review is used in transitions. |
| 8 | Enters Draft from the initial marker. |
| 9 | Submit moves Draft to In review. |
| 10 | Request changes returns In review to Draft. |
| 11 | Approve reaches Published when checks have passed. |
| 12–13 | Links Published to the final marker and closes the diagram. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-state-machine.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/state-machine/draw-code.mjs" state-machine-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/state-machine/draw-code.mjs) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports the scene, routing and binding check APIs. |
| 3–6 | Sets the scene, text color and shared state centerline, then writes the title. |
| 8–15 | Uses a filled circle for entry and a ring with a center dot for completion. Binds to the outer circle. |
| 17–23 | Groups a frame and its label by state. The frame is the binding target and carries the state ID. |
| 25–30 | Places the initial marker, three states and final marker on one row with room for labels. |
| 32–34 | Joins the entry and forward chain with four straight bound arrows. |
| 35–38 | Routes Request changes from In review back to Draft below both states, using bottom ports. |
| 40–42 | Places the two forward labels above their lines and the return label below the return. |
| 43–44 | Checks native bindings and saves the scene. |
