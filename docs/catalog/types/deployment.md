---
title: "Deployment"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Which host runs each replica and which port connects them? Two zones, hosts and replicas connected by a named port."
---

# Deployment

[Diagram examples](../README.md)

Which host runs each replica and which port connects them? Two zones, hosts and replicas connected by a named port.

| PlantUML | JavaScript |
| --- | --- |
| ![Deployment from PlantUML](../../../skills/locus-draw/assets/types/deployment/plantuml.png) | ![Deployment from JavaScript](../../../skills/locus-draw/assets/types/deployment/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/deployment/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/deployment/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/deployment/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-deployment.md) | [Source](../../../skills/locus-draw/assets/types/deployment/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/deployment/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/deployment/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-deployment.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-deployment.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/deployment/plantuml.puml" \
  --out-dir out/deployment-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read [`plantuml.puml`](../../../skills/locus-draw/assets/types/deployment/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1–2 | Opens the diagram and asks PlantUML to lay it out from left to right. |
| 4–5 | Opens the Zone A boundary and places the host `vm-a` inside it. |
| 6–8 | Places instance 1 of Orders API v2.4.1 on `vm-a` and closes the host and zone. |
| 9–10 | Opens the Zone B boundary and places the host `vm-b` inside it. |
| 11–13 | Places instance 2 of the same service version on `vm-b` and closes the host and zone. |
| 15–16 | Connects instance 1 to instance 2 over HTTPS on port 443, then ends the diagram. The aliases identify the two ends. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-deployment.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/deployment/draw-code.mjs" deployment.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/deployment/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–14 | Center the lines in a colored frame. Group each label with its frame and use the frame as the binding target. |
| 16–20 | Bind both ends of each connection. Allow individual links to override sides, color or dash style. |
| 22–24 | Place short relation or scope labels outside the cards. |
| 26–27 | Nest each instance name under its zone and host. Both instances run the same version. |
| 29–30 | Label the one-way network connection with protocol and port. |
| 32 | Write the editable scene to the requested path. |
