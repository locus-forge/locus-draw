---
title: How the Locus Draw skill works
type: overview
status: active
updated: "2026-12-29T02:18:46Z"
source_commit: "652804683487"
update_event: "user_request"
context: "changes=L files=19"
description: "Choose a JavaScript example and verify the outputs the reader needs."
---

# How the Locus Draw skill works

[The skill](../../../skills/locus-draw/SKILL.md) starts with a question the
reader should be able to answer. An agent verifies the facts, chooses the
diagram type and writes a JavaScript module. The same module can produce
an [editable scene](resources/draw-overview.excalidraw), images and HTML.

![A JavaScript module turns project data into editable and shareable versions of one scene](../../../locus-draw.png)

The [overview source](resources/author-with-an-agent.mjs) uses handwritten
text and binds each arrow to the cards it connects. To rebuild it, choose
a new output directory in a built checkout.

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
[diagram types](../../../skills/locus-draw/references/composition-types/index.md) and [JavaScript authoring](../../../skills/locus-draw/references/diagrams-js/authoring.md).
Each type reference identifies the APIs it uses and the parts the author
must compose by hand. [Getting started](../draw-a-diagram.md) covers setup.

## One PNG from several JavaScript files

“Draw the project files, show which command to run and include the resulting diagram.”

Ask the agent to [place the parts in one entry point](../../../skills/locus-draw/references/diagrams-js/modular-architecture.md#compose-a-static-drawing).
The [composition example](../../../skills/locus-draw/assets/examples/composition/compose.mjs)
uses the same reservation drawing in the walkthrough and the standalone PNG.
Run it from a project with Draw installed locally. Choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/examples/composition/compose.mjs" out/walkthrough
```

Open `out/walkthrough/scene.png` and follow the ten-minute setting to the
hold step. To adapt it, copy all four JavaScript files from the composition
directory together. Keep the imports relative and adjust the positions in
`compose.mjs`.

## An editable C4 diagram

“Show where a loan request goes after it leaves the web client.”

The agent can start with the [C4 container reference](../../../skills/locus-draw/references/diagrams-js/type-c4-container.md)
and adapt [the library example](../../catalog/types/c4-container.md).
The system boundary groups the client, the loan API and the data store.
The arrows show which component makes each request.

Run the module in a project where Draw is installed locally.

```sh
cp node_modules/@locus-forge/locus-draw/skills/locus-draw/assets/types/c4-container/draw-code.mjs loans.mjs
node loans.mjs out/loans.excalidraw
```

Open the file in Excalidraw, follow the request to PostgreSQL and check
that the arrows follow their cards when moved. For a rendered image too,
use `await scene.export("out/loans")` at the end of the module. Inspect
`scene.png` at reading size and check `diagnostics.json` before sharing it.

For a change inside one container, [trace the affected paths](../../../skills/locus-draw/references/composition-types/craft-architecture.md#component-changes).
Give all peer components one rectangle size. Place the changed route first.
Connect alternatives at their real handoffs. Check the path to the effect and
the return to the state owner at reading zoom.

## A task tree rebuilt from data

“`tasks.json` holds our tasks and their dependencies. We need a task
tree for each team, and we will update the trees every week.”

Use [tree layout](../../../skills/locus-draw/references/diagrams-js/layout.md#tree-layout-and-data-only-specs)
to turn subtasks into `children`. Express dependencies across branches as
`secondaryEdges`. Read the data in the module and render one tree for each
team. Check that changes to the input appear in the next build and compare
the longest labels against the available space.

For repeatable weekly builds, hand over the script, the input format,
the scenes and the command to run when the data changes.
