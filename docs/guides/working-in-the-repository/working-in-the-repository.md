---
title: Working in the Locus Draw repository
type: guide
status: active
updated: "2026-12-27T22:00:45Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=654"
description: "Illustrated map and workflows for the Locus Draw source checkout."
---

# Working in the Locus Draw repository

This repository contains the Draw CLI and TypeScript library, the packaged
agent skill, and the documentation and examples that ship with them.

## Find the code and guides

![Repository tree with callouts for the drawing primitives, the skill entry point, JavaScript references, and runnable examples](resources/repository-tree.png)

[Map source](resources/repository-tree.mjs) ·
[Rebuild an editable copy](#rebuild-these-figures)

The [documentation index](../../index.md) links to the authoring guides and
contracts. In a source checkout, see **Find the code and tests** in
`AGENTS.md` for the source and test locations.

## Work from a checkout

Run `npm ci` from the repository root with a Node.js version supported by
`package.json`. The package's `prepare` script builds `dist/`. Run
`node dist/bin/locus-draw.js doctor` to check the available renderers.
See [runtime setup](../../../skills/locus-draw/references/setup/installation.md)
to select a specific Chromium executable.

### Build a diagram

![Choose a JavaScript template or a custom scene, inspect the outputs and revise the source](resources/author-workflow.png)

[Workflow source](resources/author-workflow.mjs) ·
[Rebuild an editable copy](#rebuild-these-figures)

Run the bundled reservation sequence from the repository root.

```sh
node skills/locus-draw/assets/types/sequence/draw-code.mjs examples/out/reservation.excalidraw
```

Open `examples/out/reservation.excalidraw` in Excalidraw. Compare the
message order with the [sequence walkthrough](../../catalog/types/sequence.md).
For image and HTML export, use the
[JavaScript and TypeScript guide](../javascript-authoring.md).

### Change Draw or its guidance

For a code change, use the source and test map in `AGENTS.md` to find the owner.
Rebuild with `npm run build`, then run `npm test` and `npm run typecheck`.
See [Contributing](../../../CONTRIBUTING.md) for branch and integration rules.

For a documentation change, edit the owning guide or the
[packaged skill](../../../skills/locus-draw/SKILL.md). If its source diagram
changes, rebuild the scene and PNG and verify the guide's links.
The [diagram type catalog](../../../docs/catalog/README.md)
links to the source and build command for each shipped skill example.

## Rebuild these figures

Run from a built checkout with `CHROMIUM_PATH` set.

```sh
figures=docs/guides/working-in-the-repository/resources
figure_out="$(mktemp -d)"
node "$figures/repository-tree.mjs" "$figure_out/repository-tree"
node "$figures/author-workflow.mjs" "$figure_out/author-workflow"
```

Open `scene.excalidraw` from each output directory to inspect or edit the figure.
When updating a figure in the guide, copy the verified `scene.png` beside its
JavaScript source using the same base name.
