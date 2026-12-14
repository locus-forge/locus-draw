---
title: "C4 Container"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Where do loan requests travel? Trace the web client, loan API and PostgreSQL store."
---

# C4 Container

[Diagram examples](../README.md)

Where do loan requests travel? Trace the web client, loan API and PostgreSQL store.

| PlantUML | JavaScript |
| --- | --- |
| ![C4 Container from PlantUML](../../../skills/locus-draw/assets/types/c4-container/plantuml.png) | ![C4 Container from JavaScript](../../../skills/locus-draw/assets/types/c4-container/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/c4-container/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/c4-container/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/c4-container/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-c4-container.md) | [Source](../../../skills/locus-draw/assets/types/c4-container/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/c4-container/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/c4-container/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-c4-container.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-c4-container.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/c4-container/plantuml.puml" \
  --out-dir out/c4-container-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read [`plantuml.puml`](../../../skills/locus-draw/assets/types/c4-container/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1–2 | Opens a UML diagram and loads the standard C4 container macros, including the system boundary and database container. |
| 4–6 | Titles the view, prefers left-to-right layout, and uses flat fills without shadows. |
| 7 | Overrides the container fill after loading the C4 library. |
| 8 | Overrides C4's default `#666666` gray relation labels with crisp black text and slate-gray arrows. |
| 10 | Opens the Library Loans system boundary. |
| 11 | Adds Reader Web with its React technology and interface responsibility. |
| 12 | Adds Loan API with its Node.js technology and request-handling responsibility. |
| 13 | Uses `ContainerDb` for the PostgreSQL Loan Store so its durable storage role has a cylinder shape. |
| 14 | Closes the system boundary. The three declarations above are its members. |
| 16 | Sends loan requests from the web unit to the API over HTTPS. |
| 17 | Sends database writes from the API to the store over SQL. |
| 18 | Closes the UML diagram. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-c4-container.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/c4-container/draw-code.mjs" c4-container-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/c4-container/draw-code.mjs) alongside the table. The script composes native shapes and text manually.

| Lines | What they do |
| --- | --- |
| 1–7 | Seed the scene, choose the C4 connector ink and center each editable text line in its allocated width. |
| 9–14 | Identify the system and enclose its three runtime units in a dashed system boundary. |
| 16–27 | Use the container fill on a closed cylinder outline and draw the front of its rim separately. The database shape carries the storage role without an extra icon. |
| 29–45 | Align every unit on the same centerline. Group the stereotype, name, technology and responsibility with the frame. Use an invisible rectangular binding target for the store. |
| 47–50 | Place the React interface, Node.js handler and PostgreSQL store in request order. |
| 52–63 | Bind the arrow to the two frames and use a solid triangular tip. Center the two-line action and protocol above the connector. |
| 65–68 | Label the HTTP request and SQL write with their protocols. |
| 70–72 | Check the card and connector geometry, validate the native arrow bindings and save the editable scene. |
