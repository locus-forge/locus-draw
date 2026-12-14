---
name: locus-draw
description: "Create editable Excalidraw scenes and PNG or SVG images from PlantUML or JavaScript/TypeScript. Reuse SVG diagrams in JS/TS scenes. Use for C4 architecture, processes, sequences, state machines, data models, and schedules."
---

# Locus Draw

## 1. Identify the requested result

1. Keep the original question, audience, language, notation, symbols, style, format and destination.
2. For an open request, [choose the explanation](references/explanations.md) before looking up a diagram type. Start with any specified question, output format or visual form.
   - “How does this system work?” needs responsibilities, state and a change traced through a rule to its result. Reserve operating steps for “How do I do this?”
   - For a named notation, go straight to its [type page](references/diagram-types.md). Keep the requested level. A free illustration needs no type.
3. Use the supplied context to resolve open choices. Ask one focused question only when the answer would change the result.
4. For a new drawing, continue to step 2. For a preview, build and check only the requested sample. Label any placeholders. For a reusable form, leave instance values blank.

- For existing examples, find the relevant route in [diagram types](references/diagram-types.md). Use the `type-<slug>.md` name to locate matching previews and sources in [the installed skill](references/runtime.md#locate-the-installed-skill). Check **Diagram examples** in the matching README if available. Report gaps.
- For code guidance, use the type page's **Minimal source** and **Limits** or the relevant [API template](references/semantic-templates.md).
- Skip installation and rendering when retrieval or explanation completes the request.

<a id="choose-the-diagram-type"></a>

## 2. Choose the view and visible facts

1. For a redraw, preserve the reference composition. For a style sample, carry over only the requested visual features.
   - Keep reading axes, groups, order, adjacency, conclusions and click targets. Repetition in a sketch indicates a pattern unless the count is explicit.
   - Let a pannable canvas grow on both axes. Respect fixed slides, print dimensions and requested page boundaries.
2. For each diagram, look up its notation in [diagram types](references/diagram-types.md). Use defaults only where the request leaves a choice.
3. Decide what one item represents, what position means and which relationships are real.
4. Choose the level of detail independently of the example. Keep required facts and anything that changes the reader's next action.
   - Title a concept with the relationship it explains and a procedure with the reader's action. Use distinct fields with known sources.
   - Omit unknown optional fields. Flag missing required facts.
   - When comparing alternatives, distinguish open fields, layout and appearance. Keep the shared facts and explicit constraints fixed.

| Reader's question | Start here |
| --- | --- |
| Which software runs where, or where does data go? | [Systems and data](references/diagram-types.md#systems-and-data) and [view conventions](references/views.md) |
| Who owns each step, what happens next, or when? | [Work and time](references/diagram-types.md#work-and-time) |
| Who reports to whom, or what depends on what? | [Relationships and dependencies](references/diagram-types.md#relationships-and-dependencies) |
| How do quantities or shares compare? | [Measurements and comparisons](references/diagram-types.md#measurements-and-comparisons) |
| How do parts fit or overlap? | [Objects and spatial regions](references/diagram-types.md#objects-and-spatial-regions) |

- **Kanban capacity** — show the snapshot time and counts against known limits. Count blocked items toward the active limit.
- **Unblocking work on that board** — add each blocked item, its blocker, known owner and next action.
- **Ordered handoffs and quality gates** — default to `sequence` for message order. Use swimlanes for ownership or a branching process for decisions and retries.
- **Task and capability trees** — start with [compact trees](references/tree-authoring.md) and borderless `open-leaf` nodes. Add secondary facts only when useful.

### Ordinary workflow cards

Start with the reader and the question. Use a matching example or library pattern when it fits.
Keep the conventions of a requested notation such as C4. For a plain process, start simple.

- Identify the input and the outcome. Give each step a title with an action and its object in the reader's language.
- Use one or two short bullets for what matters at that step. Put the actor once above the group when ownership matters.
- Label an arrow with the result passed on or the condition for taking that path. Make the two outcomes of a decision distinct.
- Omit extra headers, repeated roles, technical parameters, methods, commands and code references unless requested.
- Prefer wide rectangular cards. Measure the longest bullet in its actual font. Keep it on one line when possible.
  Check readability with several adjacent steps visible. Adjust spacing and scale before narrowing cards or shrinking text.

For example, **Check the delivery package** tells the reader what to do.
“Confirm that the model and settings are present” and “Stop if a file is missing” explain the check.
The success arrow carries “Complete package” to **Publish the package**.

## 3. Select the route

- For native PlantUML, use the type's PlantUML page and skip Draw setup.
  - For a comparison, [choose the variants](references/explore-variants.md) before rendering.
  - Render each requested [PNG](references/transfer.md#native-png) or [SVG](references/transfer.md#native-svg) directly, then follow step 5.
- If Draw is needed and missing, follow [package setup](references/runtime.md#install-draw) in the consuming project.

1. Run `npx --no-install locus-draw settings` in the consuming project.
2. Resolve `method` and `style` independently using [settings](references/settings.md). For each, follow the explicit request, then project and user preferences.
   - For keys with `source: defaults`, use `js` for method and `handwritten` for style. The CLI reports `text` and `plantuml` for compatibility.
   - Save preferences only on request.
3. Check **Limits** on the selected route’s page. Use minimal examples for syntax. Preserve the required facts even if you need a different composition.

| Source or goal | Route |
| --- | --- |
| Existing `LM_*` macro calls or schema-v1 JSON | Use [legacy mode](#legacy-mode-for-locus-map-and-existing-sources). |
| Ordinary PlantUML, including [details and sources](references/details.md) in comments | [Transfer](references/transfer.md) the composition as written. Comment-only `LM_Details` and `LM_Sources` stay on this route. |
| Author or redraw in JS/TS | Follow [JS/TS authoring](references/javascript-authoring.md). Preserve roles, grouping and direction during conversion. |
| Self-contained interactive HTML/SVG | Use `new Scene({ target: "t3-html" })` with `scene.toHtml()` or `scene.writeHtml()`. See [HTML export](references/javascript-authoring.md#export-self-contained-html). |
| Place a finished SVG in another scene | Follow [SVG reuse](references/javascript-authoring.md#reuse-an-svg-diagram). |

- If `settings` reports libraries or packs, or a companion skill applies, inspect the relevant conventions. Otherwise skip library commands.
  - The settings output includes conventional libraries. Inspect each relevant library with `npx --no-install locus-draw library show <name> --json`. Read `guidancePath` when present.
  - Only import trusted modules. Discovery alone never authorizes executing code from an untrusted checkout.
  - Prefer trusted library components, themes and `AssetRegistry.fromConfig()` packs. Keep Draw responsible for layout, routing, export and verification.

## 4. Compose and build

For new or substantially revised sources, [record the choice](references/explanations.md#source-record) in comments. Check the [build caption](references/explanations.md#build-caption) separately on new examples.

1. For a requested comparison, follow [Explore diagram variants](references/explore-variants.md). Otherwise build one suitable design.
2. Select a representation that preserves the facts.
   - Use [semantic templates](references/semantic-templates.md) for a fitting grid, sequence, swimlane or heatmap. Reserve `flow.band` for dense concurrent lane-by-stage work that passes its occupancy checks.
   - For custom cards, owner columns, sections or routes, use [JS layout](references/javascript-layout.md) with `nodeCard` or trusted `PlacedBlock` helpers.
   - Keep [C4 roles and boundaries](references/views.md#c4-composition-and-ownership) regardless of font. Compose people, systems, containers, store cylinders and components manually in JS for standard C4 notation.
   - Use `c4.container` only for a grid of 2–6 internal containers without external actors or cylinders. Its arrows are editable and unbound.
3. Apply the selected appearance before measuring.
   - For handwritten Excalifont with solid fills, use `new Scene({ style: "handwritten" })`, `buildDiagramSpec(spec, { style: "handwritten" })` or `build --style handwritten`.
   - For [plain JS text](references/javascript-authoring.md#choose-the-appearance), use `style: "default"` plus `family: 2` on text calls.
   - For PlantUML, use `build --style default` to override saved handwriting. For `draw` or a custom style, [include the style file](references/style.md).
   - Use shape for role and pair meaningful color with a label or another cue.
4. Preserve requested symbols and project conventions. Skip lookup when a native C4 symbol or label suffices.
   - Use known IDs directly on ordinary JS cards. With `AssetRegistry.bundled("tech")` use `database-sql`, `api-plug`, `load-balancer`, `cache-bolt` or `message-broker`. With core use `arch_message_queue_03-07` for a generic queue.
   - Check [common IDs](references/icon-catalog.md) before a bounded English search for missing concepts. Keep the requested language on the canvas.
5. For unfamiliar cards, measure one item with the chosen style and test the longest label. Continue with the full drawing unless the user requested a preview first.
6. Define real links before placement. Keep the entry visible and trace the path to the outcome. Label actions, branch outcomes and payloads.
   - In JS use `layout.connect` and soft connectors by default. Keep aligned links straight, curve offset links gently and round bends unless sharp corners are requested.
   - For movable endpoints use `layout.connectRouted` with `bindings: true` and suitable targets.
   - After the first PlantUML transfer, adjust [placement](references/placement.md) only where needed. Attach supporting details to named elements.
7. Follow [the JS split rules](references/javascript-authoring.md#separate-data-rendering-and-html-chrome) for living data, shared components and scripts over 150 nonblank lines. Use `toHtmlFragment()` for custom HTML shells. Avoid `html.replace(...)`.
8. Build the requested output. For JS, inspect the applicable build or HTML diagnostics before delivery.

## 5. Check and hand over

1. For a finished diagram, answer the original question from the visible canvas alone.
   - Show required facts and guards even when the inspector is closed.
   - Check totals, labels, language and legend against the source.
2. For drafts, mark samples and unknowns. For blank forms, check that fields are clear and usable.
3. Inspect every page or interactive view at its intended size. For a pannable canvas use Fit for orientation, then inspect each region at reading zoom.
4. Trace required paths from entry to outcome. Verify endpoints, branch conditions, payloads and requested click targets.
5. Follow [route checks](references/checks.md) for diagnostics, fit and editability. Inspect the scene separately when needed. Use [transfer diagnostics](references/transfer.md#diagnose-a-refusal) for PlantUML failures.
   - Rebuild repairs from source. If a limit forces a split or loss of facts, explain the options and get agreement before changing scope.
6. Report checks actually performed and any gaps. Deliver only the requested stage.
   - Stop at a requested preview or comparison. If the user delegates the choice and asks for a final result, choose and finish.
   - For finished diagrams include the source, outputs and rebuild command. Keep illustrations beside their document by project convention.
   - Pass spatial requirements and agreed deviations to any reviewer.

## Legacy mode for Locus Map and existing sources

- For the `locus-map.puml` dialect and `LM_*` macro calls, use [Legacy PlantUML](references/plantuml.md). For schema-v1 JSON use [Legacy schema](references/source-schema.md). Then follow [legacy commands](references/runtime.md#legacy-source-commands).
- Choose [card presentation](references/presentation-profiles.md) for schema-v1. Standard C4 overviews use `c4-reference-v1`, workflows `editorial-v5` and task boards `task-card-v1` by default.
- Check the longest title and body at the chosen width. Use [legacy layout](references/layout.md), [descriptions](references/descriptions.md) or [arrow ports](references/common-cases.md) for repairs.
