---
title: "Card presentations"
type: guide
status: active
updated: "2026-12-12T00:22:24Z"
source_commit: "6e8809319cca"
update_event: "sync"
context: "changes=XL files=371 task=T-26"
description: "Compare the same checkout in the two title-first profiles, then inspect the earlier quote verification views."
---

# Card presentations

[Diagram examples](README.md)

Compare the same checkout in the two title-first profiles, then inspect the earlier quote verification views.

## Standard C4

Compare the seven entity silhouettes with the legend and the anatomy of a single card.

| PlantUML |
| --- |
| ![Standard C4 from PlantUML](../../skills/locus-draw/assets/examples/presentation-profiles/c4-reference-v1.png) |
| [Source](../../skills/locus-draw/assets/examples/presentation-profiles/c4-reference-v1.puml) · [Scene](../../skills/locus-draw/assets/examples/presentation-profiles/c4-reference-v1.excalidraw) · [PNG](../../skills/locus-draw/assets/examples/presentation-profiles/c4-reference-v1.png) · [Reference](../../skills/locus-draw/references/profiles/c4-reference-v1.md) |

From a project with [Draw installed](../../skills/locus-draw/references/runtime.md#install-draw), set `CHROMIUM_PATH` and choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --mode legacy --style default --source "$skill_dir/assets/examples/presentation-profiles/c4-reference-v1.puml" --out-dir out/c4-reference-v1 --chromium "$CHROMIUM_PATH"
```

## Title-first C4

Trace checkout, build and browser. The bracketed role and technology share a line below the title.

| PlantUML |
| --- |
| ![Title-first C4 from PlantUML](../../skills/locus-draw/assets/examples/presentation-profiles/c4-modern-v2.png) |
| [Source](../../skills/locus-draw/assets/examples/presentation-profiles/c4-modern-v2.puml) · [Scene](../../skills/locus-draw/assets/examples/presentation-profiles/c4-modern-v2.excalidraw) · [PNG](../../skills/locus-draw/assets/examples/presentation-profiles/c4-modern-v2.png) · [Reference](../../skills/locus-draw/references/profiles/c4-modern-v2.md) |

From a project with [Draw installed](../../skills/locus-draw/references/runtime.md#install-draw), set `CHROMIUM_PATH` and choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --mode legacy --style default --source "$skill_dir/assets/examples/presentation-profiles/c4-modern-v2.puml" --out-dir out/c4-modern-v2 --chromium "$CHROMIUM_PATH"
```

## Title-first editorial

Trace the same build and preview. The build card keeps the technology and omits the C4 stereotype.

| PlantUML |
| --- |
| ![Title-first editorial from PlantUML](../../skills/locus-draw/assets/examples/presentation-profiles/editorial-v4.png) |
| [Source](../../skills/locus-draw/assets/examples/presentation-profiles/editorial-v4.puml) · [Scene](../../skills/locus-draw/assets/examples/presentation-profiles/editorial-v4.excalidraw) · [PNG](../../skills/locus-draw/assets/examples/presentation-profiles/editorial-v4.png) · [Reference](../../skills/locus-draw/references/profiles/editorial-v4.md) |

From a project with [Draw installed](../../skills/locus-draw/references/runtime.md#install-draw), set `CHROMIUM_PATH` and choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --mode legacy --style default --source "$skill_dir/assets/examples/presentation-profiles/editorial-v4.puml" --out-dir out/editorial-v4 --chromium "$CHROMIUM_PATH"
```

## Editorial cards

Read the quote verification flow with fixed-width editorial cards.

| PlantUML |
| --- |
| ![Editorial cards from PlantUML](../../skills/locus-draw/assets/examples/presentation-profiles/editorial-v2.png) |
| [Source](../../skills/locus-draw/assets/examples/presentation-profiles/editorial-v2.puml) · [Scene](../../skills/locus-draw/assets/examples/presentation-profiles/editorial-v2.excalidraw) · [PNG](../../skills/locus-draw/assets/examples/presentation-profiles/editorial-v2.png) · [Reference](../../skills/locus-draw/references/common-cases.md) |

From a project with [Draw installed](../../skills/locus-draw/references/runtime.md#install-draw), set `CHROMIUM_PATH` and choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --mode legacy --style default --source "$skill_dir/assets/examples/presentation-profiles/editorial-v2.puml" --out-dir out/editorial-v2 --chromium "$CHROMIUM_PATH"
```

## Editorial roles

Compare role-specific frames on the same quote verification flow.

| PlantUML |
| --- |
| ![Editorial roles from PlantUML](../../skills/locus-draw/assets/examples/presentation-profiles/editorial-v3.png) |
| [Source](../../skills/locus-draw/assets/examples/presentation-profiles/editorial-v3.puml) · [Scene](../../skills/locus-draw/assets/examples/presentation-profiles/editorial-v3.excalidraw) · [PNG](../../skills/locus-draw/assets/examples/presentation-profiles/editorial-v3.png) · [Reference](../../skills/locus-draw/references/profiles/editorial-v3.md) |

From a project with [Draw installed](../../skills/locus-draw/references/runtime.md#install-draw), set `CHROMIUM_PATH` and choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --mode legacy --style default --source "$skill_dir/assets/examples/presentation-profiles/editorial-v3.puml" --out-dir out/editorial-v3 --chromium "$CHROMIUM_PATH"
```

## Modern C4

Compare the quote service and its collaborators with the editorial views.

| PlantUML |
| --- |
| ![Modern C4 from PlantUML](../../skills/locus-draw/assets/examples/presentation-profiles/c4-modern-v1.png) |
| [Source](../../skills/locus-draw/assets/examples/presentation-profiles/c4-modern-v1.puml) · [Scene](../../skills/locus-draw/assets/examples/presentation-profiles/c4-modern-v1.excalidraw) · [PNG](../../skills/locus-draw/assets/examples/presentation-profiles/c4-modern-v1.png) · [Reference](../../skills/locus-draw/references/profiles/c4-modern-v1.md) |

From a project with [Draw installed](../../skills/locus-draw/references/runtime.md#install-draw), set `CHROMIUM_PATH` and choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --mode legacy --style default --source "$skill_dir/assets/examples/presentation-profiles/c4-modern-v1.puml" --out-dir out/c4-modern-v1 --chromium "$CHROMIUM_PATH"
```

## Override a single node

Inspect the checkout card to see how a custom icon, outline and badge move with its frame.

| PlantUML |
| --- |
| ![Override a single node from PlantUML](../../skills/locus-draw/assets/examples/presentation-profiles/node-appearance.png) |
| [Source](../../skills/locus-draw/assets/examples/presentation-profiles/node-appearance.puml) · [Scene](../../skills/locus-draw/assets/examples/presentation-profiles/node-appearance.excalidraw) · [PNG](../../skills/locus-draw/assets/examples/presentation-profiles/node-appearance.png) · [Reference](../../skills/locus-draw/references/node-appearance.md) |

From a project with [Draw installed](../../skills/locus-draw/references/runtime.md#install-draw), set `CHROMIUM_PATH` and choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --mode legacy --style default --source "$skill_dir/assets/examples/presentation-profiles/node-appearance.puml" --out-dir out/node-appearance --chromium "$CHROMIUM_PATH"
```
