---
title: "Compatibility starters"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Build a fresh editable scene on demand. The five originals ship with a source and preview."
---

# Compatibility starters

[Diagram examples](README.md)

Build a fresh editable scene on demand. The five originals ship with a source and preview.

## Shop backend

Follow the component calls in the legacy source used by Locus Map.

| PlantUML |
| --- |
| ![Shop backend from PlantUML](../../skills/locus-draw/assets/examples/c4.png) |
| [Source](../../skills/locus-draw/assets/examples/c4.puml) · [PNG](../../skills/locus-draw/assets/examples/c4.png) · [Reference](../../skills/locus-draw/references/legacy/build-and-preview.md) |

From a project with [Draw installed](../../skills/locus-draw/references/setup/installation.md#install-draw), set `CHROMIUM_PATH` and choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --mode legacy --style default --source "$skill_dir/assets/examples/c4.puml" --out-dir out/c4 --chromium "$CHROMIUM_PATH"
```

## Shop context in PlantUML

Trace the customer’s cart submission and inspect the legacy details and citations.

| PlantUML |
| --- |
| ![Shop context in PlantUML from PlantUML](../../skills/locus-draw/assets/examples/minimal.png) |
| [Source](../../skills/locus-draw/assets/examples/minimal.puml) · [PNG](../../skills/locus-draw/assets/examples/minimal.png) · [Reference](../../skills/locus-draw/references/legacy/build-and-preview.md) |

From a project with [Draw installed](../../skills/locus-draw/references/setup/installation.md#install-draw), set `CHROMIUM_PATH` and choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --mode legacy --style default --source "$skill_dir/assets/examples/minimal.puml" --out-dir out/minimal --chromium "$CHROMIUM_PATH"
```

## Shop context in JavaScript

Declare two nodes in a row and connect the customer to the shop. Check the layout before writing the scene.

| JavaScript |
| --- |
| ![Shop context in JavaScript from JavaScript](../../skills/locus-draw/assets/examples/minimal-js.png) |
| [Source](../../skills/locus-draw/assets/examples/minimal.mjs) · [PNG](../../skills/locus-draw/assets/examples/minimal-js.png) · [Reference](../../skills/locus-draw/references/diagrams-js/authoring.md) |

From a project with [Draw installed](../../skills/locus-draw/references/setup/installation.md#install-draw), choose a new output file.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/examples/minimal.mjs" shop.excalidraw
```

## Checkout story

Follow how the cart becomes an order and how payment changes the order state.

| PlantUML |
| --- |
| ![Checkout story from PlantUML](../../skills/locus-draw/assets/examples/editorial.png) |
| [Source](../../skills/locus-draw/assets/examples/editorial.puml) · [PNG](../../skills/locus-draw/assets/examples/editorial.png) · [Reference](../../skills/locus-draw/references/legacy/build-and-preview.md) |

From a project with [Draw installed](../../skills/locus-draw/references/setup/installation.md#install-draw), set `CHROMIUM_PATH` and choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --mode legacy --style default --source "$skill_dir/assets/examples/editorial.puml" --out-dir out/editorial --chromium "$CHROMIUM_PATH"
```

## Parcel transfer

Inspect the curved handoff between sender and recipient. This compatibility source preserves its Russian labels.

| PlantUML |
| --- |
| ![Parcel transfer from PlantUML](../../skills/locus-draw/assets/examples/curved.png) |
| [Source](../../skills/locus-draw/assets/examples/curved.puml) · [PNG](../../skills/locus-draw/assets/examples/curved.png) · [Reference](../../skills/locus-draw/references/legacy/build-and-preview.md) |

From a project with [Draw installed](../../skills/locus-draw/references/setup/installation.md#install-draw), set `CHROMIUM_PATH` and choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --mode legacy --style default --source "$skill_dir/assets/examples/curved.puml" --out-dir out/curved --chromium "$CHROMIUM_PATH"
```
