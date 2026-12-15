---
title: "DP integration"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "How do two producers reach two consumers through the data platform? Two incoming and two outgoing feeds."
---

# DP integration

[Diagram examples](../README.md)

How do two producers reach two consumers through the data platform? Two incoming and two outgoing feeds.

| PlantUML | JavaScript |
| --- | --- |
| ![DP integration from PlantUML](../../../skills/locus-draw/assets/types/dp-integration/plantuml.png) | ![DP integration from JavaScript](../../../skills/locus-draw/assets/types/dp-integration/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/dp-integration/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/dp-integration/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/dp-integration/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-dp-integration.md) | [Source](../../../skills/locus-draw/assets/types/dp-integration/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/dp-integration/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/dp-integration/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-dp-integration.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-dp-integration.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/dp-integration/plantuml.puml" \
  --out-dir out/dp-integration-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read the [complete source](../../../skills/locus-draw/assets/types/dp-integration/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the UML source. |
| 2 | Read upstream producers on the left and downstream consumers on the right. |
| 3–6 | Declare both source feeds and both consumers. |
| 7–11 | Keep ingestion and publication inside the platform boundary. |
| 12–15 | Label each feed and output so shared endpoints remain unambiguous. |
| 16 | Close the source. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-dp-integration.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/dp-integration/draw-code.mjs" dp-integration.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/dp-integration/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–14 | Center the lines in a colored frame. Group each label with its frame and use the frame as the binding target. |
| 16–20 | Bind both ends of each connection. Allow individual links to override sides, color or dash style. |
| 22–24 | Place short relation or scope labels outside the cards. |
| 26–27 | Draw the enclosing region first so its contents and edges remain visible. |
| 29–34 | Place both sources on the left and both consumers on the right of the two-stage platform. |
| 36–45 | Identify the payload on each interface and the validated rows passed inside the platform. |
| 47 | Write the editable scene to the requested path. |
