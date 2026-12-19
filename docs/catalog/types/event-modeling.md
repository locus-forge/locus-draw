---
title: "Event modeling"
type: guide
status: active
updated: "2026-12-19T00:05:22Z"
source_commit: "d268e720a62a"
update_event: "user_request"
context: "changes=M files=5"
description: "How does a user command become a stored event and a read model? One command, event and read model."
---

# Event modeling

[Diagram examples](../README.md)

How does a user command become a stored event and a read model? One command, event and read model.

| PlantUML | JavaScript |
| --- | --- |
| ![Event modeling from PlantUML](../../../skills/locus-draw/assets/types/event-modeling/plantuml.png) | ![Event modeling from JavaScript](../../../skills/locus-draw/assets/types/event-modeling/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/event-modeling/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/event-modeling/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/event-modeling/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-event-modeling.md) | [Source](../../../skills/locus-draw/assets/types/event-modeling/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/event-modeling/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/event-modeling/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-event-modeling.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-event-modeling.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/event-modeling/plantuml.puml" \
  --out-dir out/event-modeling-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read the [complete source](../../../skills/locus-draw/assets/types/event-modeling/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the UML source. |
| 2–5 | Use one lane per role in an interaction. |
| 6–9 | Follow a rename command to its persisted fact and projection. |
| 10 | Close the source. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-event-modeling.md)

The dots mark separate contacts. The final update goes from the read model
to the editor. It does not pair either of the journal's messages with a reply.

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/event-modeling/draw-code.mjs" event-modeling.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/event-modeling/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–11 | Select the interaction template and declare the editor, command handler, journal and read model in display order. |
| 13–19 | Trace the command, durable event, projection and update returned to the editor. |
| 21–22 | Stop on invalid input and save the successful result. |
