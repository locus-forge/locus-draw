---
title: JavaScript/TypeScript authoring
type: guide
status: active
updated: "2026-11-30T22:43:46Z"
source_commit: "3ff7bcaf3f36"
update_event: "user_request"
context: "changes=L files=17"
description: "Links to the installed JavaScript/TypeScript guide and explains the library boundary."
---

# JavaScript/TypeScript authoring

The Draw skill ships the [JavaScript/TypeScript authoring guide][authoring].
Follow that guide to choose an API, run a `.mjs` or `.ts` file, and export a PNG
and optional SVG alongside the editable scene with [one Node command][export].
It links the bundled starter, strict template specs, and custom layout recipes.
To place a finished diagram in a larger scene, see [SVG reuse][svg-reuse].

## Choose the appearance

See [typography, cards, and connectors][appearance] in the installed skill.

## Tree layout and data-only specs

See [tree and process layout][trees] for JavaScript/TypeScript.

### Data-only CLI fallback

See the [tree spec and commands][tree-cli] for a JSON-only source.

## Library and application ownership

The intended shared boundary is:

| Locus Draw | Consuming application, such as Locus Map |
| --- | --- |
| Public JS/TS diagram vocabulary and reusable templates | Source research, evidence, and truth of the modeled system |
| Card measurement, primitive composition, geometry | Reader questions, view selection, semantic grouping and ordering |
| Layout strategies, edge routing and label placement | Choosing the suitable genre and expressing supported layout intent |
| Scene generation and geometry/binding diagnostics | Workflow, review, retries and artifact lifecycle |
| Generic rendering capabilities | Viewer navigation, selection, evidence panels, persistence and reconciliation |

The application decides that an object is a component, action, actor, or
artifact; the library applies the selected representation. It must not infer
project facts from coordinates. Application-specific semantic APIs may wrap the
shared API, but should not become an independently evolving geometry engine.

The [shared graph-layout API](../contracts/graph-layout.md) provides an opt-in, browser-safe
measured geometry boundary for automatic placement, orthogonal routing and labels,
plus engine-free component and sequence geometry. Map supplies its admitted labels,
shapes, defaults and reader policy; the library does not interpret Map's semantic
types. This route does not replace `diagram.flow` or change existing template
geometry.

The migration is incremental: Map still owns card content/profile selection,
containment and message-order semantics, the authoring/build process and official
browser scene conversion. The library calculates component packing and sequence
paths/lifelines from that resolved input. Broader measurement and composition
extraction remain later work. Saved scenes are admitted without automatic
re-layout. These local source changes do not imply that the new API is already
published on npm.

[authoring]: ../../skills/locus-draw/references/javascript-authoring.md
[appearance]: ../../skills/locus-draw/references/javascript-authoring.md#choose-the-appearance
[trees]: ../../skills/locus-draw/references/javascript-layout.md#tree-layout-and-data-only-specs
[tree-cli]: ../../skills/locus-draw/references/javascript-layout.md#data-only-cli-fallback

[export]: ../../skills/locus-draw/references/javascript-authoring.md#export-a-scene-and-png
[svg-reuse]: ../../skills/locus-draw/references/javascript-authoring.md#reuse-an-svg-diagram
