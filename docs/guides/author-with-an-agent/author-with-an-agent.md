---
title: How the Locus Draw skill works
type: overview
status: active
updated: "2026-12-27T23:05:12Z"
source_commit: "3a4dcd274138"
update_event: "user_request"
context: "changes=L files=19"
description: "Separate three authoring inputs and identify the skill default."
---

# How the Locus Draw skill works

[The skill](../../../skills/locus-draw/SKILL.md) starts from what the reader
will do with the diagram. That purpose selects the files to deliver, the files
select one of three routes, and each route names the references to open. The
agent then builds, inspects the PNG or scene and hands the files over.

![Plain PlantUML, PlantUML with Draw extensions, and the default JavaScript or TypeScript route produce editable Excalidraw scenes and PNGs](../../../locus-draw.png)

The [overview source](resources/author-with-an-agent.mjs) uses Draw's JS API
with `style: "handwritten"` for Excalifont text and keeps the authored card fills.
Its three inputs distinguish plain PlantUML, PlantUML with Draw extensions
(`LM_Details(...)`, `LM_Sources(...)` and optional position adjustments), and JavaScript/TypeScript.
The skill recommends JS/TS when no request or saved preference selects a route.
Supporting details remain in the build's JSON sidecar for a consuming application.
Each connector is bound to its endpoint cards in the [editable scene](resources/draw-overview.excalidraw).
To rebuild the scene and PNG from a built checkout, set `CHROMIUM_PATH` to the
browser executable and choose a new output directory.

```sh
node docs/guides/author-with-an-agent/resources/author-with-an-agent.mjs out/draw-overview
```

## Open the installed skill

From a project with the Draw package installed, resolve its entry file.

```sh
node --input-type=module -e 'console.log(import.meta.resolve("@locus-forge/locus-draw/skill"))'
```

Read the returned `SKILL.md` and resolve the [reference index](../../../skills/locus-draw/references/index.md)
relative to it. The index links to the [explanation prompts](../../../skills/locus-draw/references/explanations/index.md),
[diagram types](../../../skills/locus-draw/references/composition-types/index.md) and both authoring methods.

When upgrading a companion skill from Draw 0.9.1, update paths relative to the installed
entry. Use `references/index.md` for discovery. The `diagrams-js` and `diagrams-plantuml`
folders share `authoring.md`, `layout.md`, `style.md`, `checks.md` and the same `type-<slug>.md`
name for each supported pair. The [legacy section](../../../skills/locus-draw/references/legacy/index.md)
covers C4 macros and schema-v1 JSON.

The references, the bundled examples and the PlantUML compatibility stub ship
with the skill. For installation, see [Getting started](../draw-a-diagram.md).

## Requests and handoffs

On a standalone request the agent asks about the purpose only when the answer
would change the route. A named format stays as requested. When the format is
open and the diagram is a graph that Draw text supports, the agent proposes a
PNG with an editable scene, because one build writes both from one source.

When Locus Map hands over the question, view and requirements, the agent works
from that input. Map keeps the document and its clickable Inspector. Draw keeps
details and citations in the source for Map to display.

For a change to an existing system, the agent traces the current routes,
places the changed path first, checks the [reading direction](../../../skills/locus-draw/references/composition-types/view-conventions.md#choose-the-reading-axis)
and [shows where the proposal joins the current components](../../../skills/locus-draw/references/composition-types/craft-architecture.md#component-changes).
The reader should be able to follow the main route without searching across
rows of cards.

## An editable C4 diagram

Request: “Show the web app, order API, and database in one shop so I can move
the cards.”

Start with the [C4 container syntax](../../../skills/locus-draw/references/diagrams-plantuml/type-c4-container.md).
Write the shop's containers and relationships in `shop.puml`. Build the file
with [PlantUML transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md).
PlantUML places the containers, and Draw turns the resulting page into
editable Excalidraw elements.

Open `shop.png` and trace the request from the web app through the API to the
database. If the layout needs an adjustment, edit the source or use
[optional position adjustments](../../../skills/locus-draw/references/diagrams-plantuml/layout.md) and
rebuild into a new directory.

| Output for a single page named `shop` | Purpose |
| --- | --- |
| `shop.excalidraw` | Edit the scene in Excalidraw |
| `shop.png` | Read and share the diagram |
| `shop.grid.json` | Find named positions for layout adjustments |
| `diagnostics.json` | Review transfer and renderer diagnostics |

Hand over the source, requested outputs and rebuild command. For clickable
CommonMark in Locus Map, attach [details to an element](../../../skills/locus-draw/references/diagrams-plantuml/details.md)
and deliver the resulting details file with the scene. Use native PlantUML
when the reader specifically wants its own PNG rendering.

## A task tree rebuilt from data

Request: “`tasks.json` holds our tasks and their dependencies. We need a task
tree for each team, and we will update the trees every week.”

1. **Result**: the agent starts from structured data. There are several inputs
   and a rebuild every week.
2. **Route**: Draw code, because a program computes each tree from the data.
3. **API**: [JavaScript/TypeScript authoring](../../../skills/locus-draw/references/diagrams-js/authoring.md)
   sends a hierarchy to `layout.tree` and gives the run commands. The agent
   writes `.ts` when the project runs TypeScript with `tsx`, otherwise `.mjs`.
4. **Layout**: the [tree layout section](../../../skills/locus-draw/references/diagrams-js/layout.md#tree-layout-and-data-only-specs)
   describes the tree data and has a script that reads it. Subtasks become
   `children`. Dependencies across branches become `secondaryEdges`.
5. **Script**: it reads `tasks.json`, builds one tree per team and writes one
   scene for each team.
6. **Look**: the agent opens the scenes in Excalidraw. When a weekly run
   also needs PNGs, the script calls `await scene.export(outDir)`.
7. **Handover**: the script, the scenes, the command for the weekly run, and
   what was not checked.
