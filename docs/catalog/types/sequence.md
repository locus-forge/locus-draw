---
title: "Sequence"
type: guide
status: active
updated: "2026-12-19T00:05:22Z"
source_commit: "d268e720a62a"
update_event: "user_request"
context: "changes=M files=5"
description: "Who calls whom and which response returns first? Calls and responses between named participants."
---

# Sequence

[Diagram examples](../README.md)

Who calls whom and which response returns first? Calls and responses between named participants.

| PlantUML | JavaScript |
| --- | --- |
| ![Sequence from PlantUML](../../../skills/locus-draw/assets/types/sequence/plantuml.png) | ![Sequence from JavaScript](../../../skills/locus-draw/assets/types/sequence/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/sequence/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/sequence/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/sequence/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-sequence.md) | [Source](../../../skills/locus-draw/assets/types/sequence/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/sequence/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/sequence/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-sequence.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-sequence.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/sequence/plantuml.puml" \
  --out-dir out/sequence-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read [`plantuml.puml`](../../../skills/locus-draw/assets/types/sequence/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1–2 | Opens and titles the exchange. |
| 4–6 | Uses flat fills and sets the shared font and size. |
| 7–13 | Styles message arrows, lifelines, and the participant boxes and their text. |
| 14 | Hides repeated boxes below the lifelines. |
| 15 | Adds a counter to each message so order is visible even across repeated participants. |
| 17 | Puts Client first and gives it the alias used in messages. |
| 18 | Puts Reservation API second, between Client and Inventory. |
| 19 | Puts Inventory third. |
| 21 | Client starts by asking Reservation API to reserve a seat. |
| 22 | Reservation API asks Inventory to hold the seat. |
| 23 | Inventory returns a hold token to Reservation API with a dashed message. |
| 24 | Reservation API uses the token in its second call to Inventory. |
| 25 | Inventory confirms to Reservation API. |
| 26 | Reservation API returns the reservation number to Client. |
| 27 | Closes the diagram. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-sequence.md)

Follow the short open tips to Inventory. The hold and confirmation
exchanges have separate strokes on its lifeline. Each dashed reply leads
back to Reservation API.

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/sequence/draw-code.mjs" sequence-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/sequence/draw-code.mjs) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports the strict template builder. |
| 3–6 | Opens a sequence spec with its template, title, and participant list. |
| 7–10 | Declares Client, Reservation API and Inventory in the required left-to-right order. |
| 11–12 | Starts the chronological list with the client request to Reservation API. |
| 13 | Adds the call from Reservation API to Inventory to hold a seat. |
| 14 | Returns the hold token from Inventory to Reservation API. |
| 15 | Calls Inventory again with the token to confirm the hold. |
| 16 | Returns confirmation to Reservation API. |
| 17 | Returns the reservation number to the original Client. |
| 18–19 | Ends the ordered trace and closes the spec. |
| 21–22 | Builds with a fixed seed and stops with the returned diagnostics if the spec fails. |
| 23–24 | Prints any diagnostics from a successful build and saves the scene. |
