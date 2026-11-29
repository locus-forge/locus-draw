---
title: Locus Draw documentation
type: index
status: active
updated: "2026-11-29T01:21:22Z"
source_commit: "3a254f9b267e"
update_event: "sync"
context: "changes=L files=21"
description: "Directs readers to authoring guides, interface contracts and system design."
---

# Locus Draw documentation

Locus Draw renders text diagrams to PNG and editable Excalidraw. The JS/TS API
can also export an authored scene and a PNG with `Scene.export()`.

## Draw a diagram

- [Draw from PlantUML](guides/draw-a-diagram.md) — install the package, write a source and open the result.
- [Author in JavaScript or TypeScript](guides/javascript-authoring.md) — pick a template, compose a diagram or set the appearance.
- [Draw with an agent](guides/author-with-an-agent/author-with-an-agent.md) — follow the skill from the reader's purpose to the handover.
- [Use the bundled icons](guides/icon-packs.md) — inspect, search and place the core and trading SVGs.
- [Diagram type catalog](../skills/locus-draw/SKILL.md#choose-the-diagram-type) — available sources, editable scenes and PNGs.

## Look up a contract

- [Package and commands](contracts/package.md) — installation surface, CLI and exports.
- [PlantUML syntax](../skills/locus-draw/references/plantuml.md), [JSON source schema](../skills/locus-draw/references/source-schema.md) and [CLI outputs](../skills/locus-draw/references/runtime.md) — the Draw text route.
- [JS/TS API](contracts/api.md) and [semantic templates](contracts/semantic-templates.md) — functions, input fields and editable scene limits.
- [Semantic redraw](contracts/semantic-redraw.md) — reproduce an existing architecture as an editable view.
- [Source admission](contracts/source.md), [scene conversion](contracts/scene.md) and [shared graph layout](contracts/graph-layout.md) — application integration.

## Understand how Draw works

- [From source to scene](system-design/source-to-scene/source-to-scene.md) — component boundaries and the PlantUML transfer sequence.
- [Diagram layout and appearance](system-design/layout-rendering/layout-rendering.md) — how layouts, cards and connections support reading order.
- [Process-band design](system-design/flow-band/flow-band.md) and the [DSL lexicon](system-design/dsl-lexicon.md) — the `flow.band` contract and checked field names.

See [contributing](../CONTRIBUTING.md), [security](../SECURITY.md) and the
[documentation rules](AGENTS.md) for this checkout.
