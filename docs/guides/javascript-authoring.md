---
title: JavaScript/TypeScript authoring
type: guide
status: active
updated: "2026-12-30T21:41:06Z"
source_commit: "ed0f93f4d078"
update_event: "user_request"
context: "changes=XL files=47"
description: "Links to the installed JavaScript/TypeScript guide and explains the library boundary."
---

# JavaScript/TypeScript authoring

Start with a `.mjs` module and a local installation of Draw.
[Getting started](draw-a-diagram.md) walks through a reservation sequence.
A TypeScript project can use the same APIs with the packaged declarations
and its own runner.

Use the [installed authoring guide][authoring] to choose the smallest API
that fits the diagram.

- For [standard C4 views](../../skills/locus-draw/references/composition-types/c4-review.md), compose cards and boundaries with `Scene`.
  For a new sequence, use `sequence.interaction` with `presentation: "classic"`.
- For the bounded `c4.container` template, sequence, swimlane, banded process or
  heatmap, pass a JavaScript object to `buildDiagramSpec`. Check `result.ok`
  before accessing `result.scene`. See [strict templates](../contracts/semantic-templates.md).
- For a small named graph use `diagram.flow`. For custom cards, trees and
  routes use `Scene` with `layout` helpers. See the [API reference](../contracts/api.md).
- For measured nodes that need automatic placement or routing, use the
  [graph-layout API](../contracts/graph-layout.md). Install its optional
  engines only when the requested layout needs them.

## Compose with primitives, elements, and containers

Even in custom JavaScript diagrams and charts, avoid assembling scenes from raw
`scene.rect`, `scene.line`, and `scene.text` pixel math. Separate three levels
([full compositional rules][composition-levels]):

1. **Primitives** — measured cards, labels, legends, analytical rows, and
   timeline marks (`nodeCard`, `fitCard`, `textBox`, `layout.pill`,
   `layout.legend`, `divider`, `keyValueRow`, `dotNode`) that size themselves
   from `scene.textMetrics`.
2. **Semantic elements** — addressable `PlacedBlock` entities and `PortRef`
   endpoints with stable IDs, `.withBindingTarget(frame)`, and optional
   `.withSemanticId(...)` inspector metadata.
3. **Containers** — explicit C4-style ownership, runtime, or chart-plot
   boundaries (`defineComponent`, `scene.module`, `layout.section`,
   `layout.windowFrame`, and `layout.row` / `layout.column` registered via
   `scene.setRoot`) that own child elements at local `(0, 0)`, enforce
   containment and routing obstacles, and expose named `ports` for
   `scene.connect`.

During code and diagram review, check custom scripts and scenes against the
[compositional boundary review][composition-checks].

## Choose the appearance

Set the style before measuring cards and placing labels. Constructors take
an explicit `style` option. To apply a saved project or user preference,
call `resolveBuildStyle()` from `@locus-forge/locus-draw/settings`.

```js
import { Scene } from "@locus-forge/locus-draw";
import { resolveBuildStyle } from "@locus-forge/locus-draw/settings";

const scene = new Scene({ style: await resolveBuildStyle() });
```

The API default is `"default"`. When neither a request nor a profile sets a style,
the agent uses print labels for C4 and classic sequences, and `"handwritten"`
elsewhere. See
[profile precedence](../contracts/package.md#settings-and-libraries) and
[typography, cards and connectors][appearance].

## Save and share

Use `scene.write("diagram.excalidraw")` for the editable scene or
`await scene.export("out/diagram", { svg: true })` to add PNG, SVG and
diagnostics in a new directory. Paths resolve from the working directory.
[Image export][export] describes Chromium and resvg. For an interactive
document, `scene.writeHtml("diagram.html")` embeds the viewer and diagram
in one file. To place a finished illustration inside another drawing, see
[SVG reuse][svg-reuse].

## Tree layout and data-only specs

Use [tree and process layout][trees] for a hierarchy, a mind map, a roadmap
or a sequence of process steps. The same tree data can drive several layouts.

### Data-only CLI fallback

The [tree spec and commands][tree-cli] show how to pass existing JSON data
to `locus-draw tree-spec`. The command writes an editable scene.

## Library and application ownership

| Locus Draw | Consuming application, such as Locus Map |
| --- | --- |
| Reusable templates and diagram APIs | Source research, evidence and the facts shown |
| Card measurement and geometry | Reader questions, grouping and order |
| Placement, edge routing and label positions | View selection and layout constraints |
| Scene generation and diagnostics | Review, retries and artifact lifecycle |
| Generic rendering and interaction | Application navigation, persistence and reconciliation |

Applications with their own diagram records can validate those data with
the [source API](../contracts/source.md) and use
[shared scene and geometry checks](../contracts/scene.md). The host retains
the original facts and metadata while Draw calculates the visual result.

[authoring]: ../../skills/locus-draw/references/diagrams-js/authoring.md
[appearance]: ../../skills/locus-draw/references/diagrams-js/style.md
[trees]: ../../skills/locus-draw/references/diagrams-js/layout.md#tree-layout-and-data-only-specs
[tree-cli]: ../../skills/locus-draw/references/diagrams-js/layout.md#data-only-cli-fallback
[export]: ../../skills/locus-draw/references/diagrams-js/authoring.md#export-a-scene-and-png
[svg-reuse]: ../../skills/locus-draw/references/diagrams-js/authoring.md#reuse-an-svg-diagram
[composition-levels]: ../../skills/locus-draw/references/diagrams-js/authoring.md#compose-in-three-levels-primitives-elements-and-containers
[composition-checks]: ../../skills/locus-draw/references/diagrams-js/checks.md#compositional-boundary-review
