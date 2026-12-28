---
title: "Deployment"
type: guide
status: active
updated: "2026-12-27T21:54:13Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Which host runs each replica and which port connects them? Two zones, hosts and replicas connected by a named port."
---

# Deployment

[Diagram examples](../README.md)

Which host runs each replica and which port connects them? Two zones, hosts and replicas connected by a named port.

![Deployment](../../../skills/locus-draw/assets/types/deployment/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/deployment/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/deployment/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/deployment/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-deployment.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/deployment/draw-code.mjs" deployment.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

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
