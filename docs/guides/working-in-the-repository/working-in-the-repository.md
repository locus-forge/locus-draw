---
title: Working in the Locus Draw repository
type: guide
status: active
updated: "2026-12-04T23:15:00Z"
source_commit: "806afb18c2fd"
update_event: "sync"
context: "changes=M files=6"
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
`package.json`. The package's `prepare` script builds `dist/`. Follow the
[runtime setup](../../../skills/locus-draw/references/transfer.md#run-a-build)
to set `CHROMIUM_PATH` for image export and make PlantUML available for
PlantUML sources.

### Build a diagram

![Authoring a diagram with Locus Draw, from a PlantUML or JS/TS source through export, inspection, and revision](resources/author-workflow.png)

[Workflow source](resources/author-workflow.mjs) ·
[Rebuild an editable copy](#rebuild-these-figures)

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

Open `scene.excalidraw` from each output directory to inspect or edit the figure.
When updating a figure in the guide, copy the verified `scene.png` beside its
JavaScript source using the same base name.
