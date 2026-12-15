---
title: Locus Draw documentation
type: index
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Directs readers to authoring guides, interface contracts and system design."
---

# Locus Draw documentation

Locus Draw renders text diagrams to PNG and editable Excalidraw. The JS/TS API
can also export an authored scene and a PNG with `Scene.export()`.

## Draw a diagram

- [Draw from PlantUML](guides/draw-a-diagram.md) — install the package, write a source and open the result.
- [Author in JavaScript or TypeScript](guides/javascript-authoring.md) — pick a template, compose a diagram or set the appearance.
- [Draw with an agent](guides/author-with-an-agent/author-with-an-agent.md) — follow the skill from the reader's purpose to the handover.
- [Use the bundled icons](guides/icon-packs.md) — inspect, search and place the four built-in packs and configured icons.
- [Build custom asset packs and libraries](guides/custom-libraries.md) — combine local SVG/PNG packs, JS card helpers, and companion domain skills.
- [Diagram examples](catalog/README.md) — compare outputs, inspect sources and rebuild editable scenes.
- [Agent skill](../skills/locus-draw/SKILL.md) — follow the workflow or look up a topic in the [reference index](../skills/locus-draw/references/index.md).

## Look up a contract

- [Package and commands](contracts/package.md) — installation surface, CLI and exports.
- [Locus Draw Library](contracts/library/library.md) — portable library directory layout, `library.json` v1 manifest, conventional discovery, and read-only CLI.
- [Legacy C4 macros](../skills/locus-draw/references/legacy/plantuml-macros.md), [JSON source schema](../skills/locus-draw/references/legacy/source-schema.md) and [CLI outputs](../skills/locus-draw/references/legacy/build-and-preview.md) — maintain existing sources.
- [JS/TS API](contracts/api.md) and [semantic templates](contracts/semantic-templates.md) — functions, input fields and editable scene limits.
- [Semantic redraw](contracts/semantic-redraw.md) — reproduce an existing architecture as an editable view.
- [Source admission](contracts/source.md), [scene conversion](contracts/scene.md) and [shared graph layout](contracts/graph-layout.md) — application integration.

## Understand how Draw works

- [Working in the repository](guides/working-in-the-repository/working-in-the-repository.md) — find the source and skill, build from a checkout, and verify changes.
- [From source to scene](system-design/source-to-scene/source-to-scene.md) — component boundaries and the PlantUML transfer sequence.
- [Diagram layout and appearance](system-design/layout-rendering/layout-rendering.md) — how layouts, cards and connections support reading order.
- [Process-band design](system-design/flow-band/flow-band.md) and the [DSL lexicon](system-design/dsl-lexicon.md) — the `flow.band` contract and checked field names.

See [contributing](../CONTRIBUTING.md), [security](../SECURITY.md) and the
[documentation rules](AGENTS.md) for this checkout.
