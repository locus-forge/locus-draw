---
title: Working in the Locus Draw repository
type: guide
status: active
updated: "2026-12-04T23:05:08Z"
source_commit: "817ace7320b0"
update_event: "created"
context: "changes=M files=9"
description: "Illustrated map and workflows for the Locus Draw source checkout."
---

# Working in the Locus Draw repository

This repository contains the Draw CLI and TypeScript library, the packaged
agent skill, and the documentation and examples that ship with them.

## Find the code and guides

![Repository tree with callouts for the drawing primitives, the skill entry point, JavaScript references, and runnable examples](resources/repository-tree.png)

[Editable repository map](resources/repository-tree.excalidraw) ·
[Map source](resources/repository-tree.mjs)

The [documentation index](../../index.md) links to the authoring guides and
contracts. In a source checkout, see **Find the code and tests** in
`AGENTS.md` for the source and test locations.

## Work from a checkout

Run `npm ci` from the repository root with a Node.js version supported by
`package.json`. The package's `prepare` script builds `dist/`. Follow the
[runtime setup](../../../skills/locus-draw/references/transfer.md#run-a-build)
to set `CHROMIUM_PATH` for image export and make PlantUML available for
PlantUML sources.

### Build a diagram

![Authoring a diagram with Locus Draw, from a PlantUML or JS/TS source through export, inspection, and revision](resources/author-workflow.png)

[Editable workflow](resources/author-workflow.excalidraw) ·
[Workflow source](resources/author-workflow.mjs)

Build the bundled reservation sequence with the checkout's CLI. Use a fresh
output directory each time.

```sh
node dist/bin/locus-draw.js build \
  --source skills/locus-draw/assets/types/sequence/plantuml.puml \
  --out-dir examples/out/checkout-reservation
```

Open `plantuml.excalidraw` and `plantuml.png` in the output directory.
For programmatic composition, use the
[JavaScript and TypeScript guide](../javascript-authoring.md).

### Change Draw or its guidance

For a code change, use the source and test map in `AGENTS.md` to find the owner.
Rebuild with `npm run build`, then run `npm test` and `npm run typecheck`.
See [Contributing](../../../CONTRIBUTING.md) for branch and integration rules.

For a documentation change, edit the owning guide or the
[packaged skill](../../../skills/locus-draw/SKILL.md). If its source diagram
changes, rebuild the scene and PNG and verify the guide's links.
The [diagram type catalog](../../../skills/locus-draw/SKILL.md#choose-the-diagram-type)
links to the source and build command for each shipped skill example.

## Rebuild these figures

Run from a built checkout with `CHROMIUM_PATH` set.

```sh
figures=docs/guides/working-in-the-repository/resources
figure_out="$(mktemp -d)"
node "$figures/repository-tree.mjs" "$figure_out/repository-tree"
node "$figures/author-workflow.mjs" "$figure_out/author-workflow"
```

Inspect each output's `scene.png` and `scene.excalidraw`. Copy the verified
pairs beside the corresponding source, using its name for both files.
