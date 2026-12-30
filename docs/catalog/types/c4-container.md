---
title: "C4 Container"
type: guide
status: active
updated: "2026-12-30T21:41:06Z"
source_commit: "ed0f93f4d078"
update_event: "user_request"
context: "changes=XL files=47"
description: "Where do loan requests travel? Trace the web client, loan API and PostgreSQL store."
---

# C4 Container

[Diagram examples](../README.md)

Where do loan requests travel? Trace the web client, loan API and PostgreSQL store.

![C4 Container](../../../skills/locus-draw/assets/types/c4-container/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/c4-container/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/c4-container/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/c4-container/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-c4-container.md)

Reader Web requests a loan over HTTPS. Loan API writes the record using
SQL. The cylinder is part of Library Loans because the system owns the
data. A separate deployment is not required for a data store to count.

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/c4-container/draw-code.mjs" c4-container-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/c4-container/draw-code.mjs) alongside the table. The script composes native shapes and text manually.

| Lines | What they do |
| --- | --- |
| 1–7 | Seed the scene, choose the C4 connector ink and center each editable text line in its allocated width. |
| 9–14 | Identify the system and enclose its three runtime units in a dashed system boundary. |
| 16–27 | Use the container fill on a closed cylinder outline and draw the front of its rim separately. The database shape carries the storage role without an extra icon. |
| 29–45 | Align every unit on the same centerline. Group the stereotype, name, technology and responsibility with the frame. Use an invisible rectangular binding target for the store. |
| 47–50 | Place the React interface, Node.js handler and PostgreSQL store in request order. |
| 52–63 | Bind the arrow to the two frames and use a solid triangular tip. Center the action and communication technology above the connector. |
| 65–68 | Label the secure request with HTTPS and the database write with SQL. |
| 70–71 | Explain the boundary, application and store shapes, link direction and abbreviations. |
| 72–74 | Check geometry and both ends of every arrow, then save the scene. |
