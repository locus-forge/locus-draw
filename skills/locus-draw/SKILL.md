---
name: locus-draw
description: "Create editable Excalidraw scenes and PNG or SVG images from PlantUML or JavaScript/TypeScript. Reuse SVG diagrams in JS/TS scenes. Use for C4 architecture, processes, sequences, state machines, data models, and schedules."
---

# Locus Draw

Choose the diagram that answers the reader's question. Keep the requested
format and destination. Draw text uses PlantUML for layout and transfers its
composition to Excalidraw. Draw code uses the public JS/TS API to compose
scenes from data, templates, or explicit placement.

Before choosing a template, retain the requested spatial model: continuous canvas or separate pages,
reading axes, grouping, order, adjacency, visible conclusions and click targets. Repeated units in a
sketch illustrate a pattern, not a universal column or node limit. Defaults fill open choices only.
A pannable canvas may grow in width and height; use Fit for orientation and reading zoom for detail.
Fixed slides, print sizes and explicitly requested pages keep their own delivery constraints.

For schema-v1 diagrams, [choose the card presentation](references/presentation-profiles.md) (defaulting standard C4 overviews to `c4-reference-v1`, workflows to `editorial-v5`, and task boards to `task-card-v1`), select catalog icons, or customize a node.

## First setup and route

From the consuming project, install Draw if needed using [package setup](references/runtime.md#install-draw).
Check the effective preferences for this project before drawing.

```sh
npx --no-install locus-draw settings
```

Resolve `method` and `style` independently: explicit request first, then a value
whose settings `source` is `project` or `user`. For `source: defaults`, use this
skill's recommendations: **JavaScript (`method: js`)** and **handwritten Excalifont
(`style: handwritten`)**. The CLI's built-in `text` / `plantuml` values are
compatibility fallbacks, not these authoring recommendations. Do not create or
change a profile unless the user asks to save a preference.

Apply the selected appearance explicitly. For handwritten, use
`new Scene({ style: "handwritten" })` or `buildDiagramSpec(spec, { style: "handwritten" })`
in JS/TS; for PlantUML transfer, use `build --style handwritten`. This preset uses
Excalifont throughout and keeps solid card fills.
Open [settings](references/settings.md) for precedence examples, custom
`assetPacks` and `libraries`, or to save a preference.

When `locus-draw settings` reports project or user `assetPacks` or `libraries`
(including conventional `.locus/draw/library/` or `~/.locus-draw/library/`
libraries), or when an active companion domain skill defines custom icons, JS
card helpers, or visual conventions, inspect configured libraries statically
before authoring:

```sh
npx --no-install locus-draw library list
npx --no-install locus-draw library show <name> --json
```

`library list` and `library show` are strictly read-only and never execute
library JavaScript. Importing a library's `.mjs` components or themes in Node
executes module top-level code, so only import modules from libraries trusted
for the current task (such as explicitly configured or user-approved libraries;
do not blindly execute code auto-discovered inside an untrusted third-party
checkout). For trusted active libraries, read `guidancePath` (`SKILL.md`),
prefer their components, theme tokens, and `AssetRegistry.fromConfig()` packs
over Draw's default card styles and bundled icons, and keep Draw responsible for
layout, routing, export, and visual verification.

Draw bundles four icon packs (`core`, `trading`, `general`, `tech`) and supports
optional external packs (such as `science`, `humanities`, and `football`) via
`assetPacks`. Discover icons progressively in small batches rather than dumping
full catalogs:

```sh
npx --no-install locus-draw assets packs
npx --no-install locus-draw assets --pack tech groups
npx --no-install locus-draw assets --pack tech list --group backend-cloud-net --limit 16 --offset 0
npx --no-install locus-draw assets search "load balancer" --pack tech --group backend-cloud-net --limit 5
```

| Need | Route |
| --- | --- |
| Editable scene or image from PlantUML | **Draw text.** Open the catalog's PlantUML page, then [transfer](references/transfer.md) for the scene, PNG, and optional SVG. |
| Image rendered by PlantUML itself | **Native PlantUML.** Use the same PlantUML page and source. Choose [PNG](references/transfer.md#native-png) or [SVG](references/transfer.md#native-svg). |
| Code, templates, or custom composition | **Draw code.** Open the catalog's JavaScript page, then [JS/TS authoring](references/javascript-authoring.md) for the API, style, and export. |
| Self-contained interactive HTML/SVG (no Chromium) | **Draw HTML.** Use `new Scene({ target: "t3-html" })` with `scene.toHtml()` or `scene.writeHtml()`; see [JS/TS HTML export](references/javascript-authoring.md#export-self-contained-html). |

To place a finished fragment in another scene, follow [Reuse an SVG diagram](references/javascript-authoring.md#reuse-an-svg-diagram).

## Choose the diagram type

Find the category in the [complete diagram type catalog](references/diagram-types.md).
Choose one of its available source routes. Each linked page gives a small example,
a complete source with line explanations, a scene and an exported PNG.

| Reader’s question | Catalog family |
| --- | --- |
| Where does software run, who owns it, or where does data go? | [Systems and data](references/diagram-types.md#systems-and-data) |
| What happens next, who acts, or when does something change? | [Work and time](references/diagram-types.md#work-and-time) |
| What depends on, provides evidence for, or contributes to what? | [Relationships and dependencies](references/diagram-types.md#relationships-and-dependencies) |
| How do quantities, shares or positions compare? | [Measurements and comparisons](references/diagram-types.md#measurements-and-comparisons) |
| How do parts fit, occupy space or overlap? | [Objects and spatial regions](references/diagram-types.md#objects-and-spatial-regions) |

For an existing PlantUML source, start with [transfer](references/transfer.md).
Use [view conventions](references/views.md) to refine the reader’s question.
For task, capability, or breakdown trees, start with [compact trees and single-line labels](references/tree-authoring.md) (defaults to borderless `open-leaf` nodes with optional pills, inline icons, WBS hybrid columns, indented checklists, and slim annotated cards).
When the user wants to brainstorm or compare several visual styles before choosing one, follow [explore diagram variants](references/explore-variants.md).

## Write and build

1. **Preserve the meaning.** Keep roles, shapes with meaning, order, and arrow
   directions. For a redraw, follow the supplied reference. Ask about purpose
   only when the answer changes the view or route.
2. **Choose the appearance.** Apply the style selected above when adapting a
   catalog example or starter; its saved appearance is illustrative.
   Keep the source appearance for `style: plantuml`.
   For `draw` or a custom style, follow [PlantUML styling](references/style.md)
   to copy and include a style file.
   JS/TS styling lives in the script. When project `assetPacks` or `libraries`
   (or a companion domain skill) are active, load configured packs with
   `AssetRegistry.fromConfig()` (or `AssetRegistry.loadPack()`) and build cards
   with the library's `PlacedBlock` helpers before routing with Draw. Otherwise
   use [semantic templates](references/semantic-templates.md)
   for bounded C4 containers, sequences, swimlanes, and banded processes:
   default end-to-end processes, handoffs, and quality gates to `sequence`
   (`sequence.interaction` or PlantUML `sequence`), and reserve `flow.band`
   strictly for genuinely dense multi-lane × multi-stage matrices with distinct
   concurrent owners that pass its occupancy stop conditions.
   Use [JS composition and layout](references/javascript-layout.md) with
   `nodeCard` for content-sized cards, nested sections, vertical owner columns,
   or custom routes.
3. **Place the flow.** Write the relationships before placing cards. Make the
   entry visible and follow the links through to the outcome. Build PlantUML as
   written first and use [grid placement](references/placement.md) where alignment
   clarifies a link. In JS, place supporting cards near the step that uses them.
   Use `layout.connect` and the layout primitives for soft connectors by default:
   straight aligned links, shallow curves between clear offset ports, and
   softly rounded bends on every multi-segment or tree turn (avoid sharp 90°
   corners unless explicitly requested with `cornerRadius: 0`).
4. **Attach supporting information.** Use [transfer details and sources](references/details.md)
   to attach supporting Markdown and citations to named PlantUML elements.
   Keep conditions, actions, and other facts needed to follow the diagram visible.
5. **Separate data, rendering, and HTML chrome.** Keep editable diagram facts
   separate from reusable layout helpers, CSS, and browser scripts: start with
   built-in Draw primitives and `scene.toHtml(...)`, promote repeated components
   to a Draw Library (`library.json`), and split living or oversized JS diagrams
   into `<name>.data.json` + a thin `<name>.mjs` entrypoint (using `toHtmlFragment()`
   instead of `html.replace(...)` if custom page chrome is required). Follow the
   exact split rules and thresholds in
   [separate data, rendering, and HTML chrome](references/javascript-authoring.md#separate-data-rendering-and-html-chrome).

## Check and hand over

First compare the actual composition with the request and reference, then inspect geometry.
Pass the spatial requirements and any agreed deviations to the reviewer with the output.
Open the exported image at its intended size; for a pannable scene inspect every reading region. Trace the path or message order, check
endpoints, branch conditions and payload labels, and verify the text fits.
Open the scene separately when editability matters. Use [checks](references/checks.md)
for the appropriate evidence and [transfer diagnostics](references/transfer.md#diagnose-a-refusal)
when an ordinary PlantUML build fails. Rebuild from the retained source after
repairs.

Hand over the source, requested outputs, and rebuild command. For a document
illustration, keep them beside the document using its repository convention,
such as a `resources/` directory.

## Legacy mode for Locus Map and existing sources

Choose the previous Draw dialect explicitly for sources that use its
`LM_*` calls or schema-v1 JSON. A normal PlantUML source uses transfer.

| When continuing a legacy source | Read in order |
| --- | --- |
| C4-PlantUML subset with Draw extensions | [Legacy PlantUML](references/plantuml.md), then [legacy commands](references/runtime.md#legacy-source-commands) |
| Schema-v1 JSON or a program that emits it | [Legacy schema](references/source-schema.md), then [legacy commands](references/runtime.md#legacy-source-commands) |
| The legacy layout or details need repair | [Legacy layout](references/layout.md) for placement, [legacy descriptions](references/descriptions.md) for details and citations |

Before placing a legacy process, check the longest title and body at the chosen profile width.
For wide cards, half-step placement, straight handoffs, forks and return paths, open
[Common Cases — choosing arrow ports](references/common-cases.md). Each case includes
a Draw source, editable scene and PNG.

### Bundled examples

Locus Map resolves `assets/locus-map.puml` and `assets/examples/c4.puml` relative
to this card. Use these examples for compatibility work. New Draw diagrams start in the
[type catalog](#choose-the-diagram-type).

| Legacy example | Source | PNG |
| --- | --- | --- |
| Shop backend components | [c4.puml](assets/examples/c4.puml) | [c4.png](assets/examples/c4.png) |
| Editorial checkout story | [editorial.puml](assets/examples/editorial.puml) | [editorial.png](assets/examples/editorial.png) |
| Minimal shop context | [minimal.puml](assets/examples/minimal.puml) | [minimal.png](assets/examples/minimal.png) |
| Parcel transfer with a curved connector | [curved.puml](assets/examples/curved.puml) | [curved.png](assets/examples/curved.png) |

For the same shop context in code, see the [JavaScript starter](assets/examples/minimal.mjs)
and its [exported PNG](assets/examples/minimal-js.png).

The package exports this card as `@locus-forge/locus-draw/skill`. Links resolve
relative to the card. The type catalog and the conditional links above are
the reading order.
