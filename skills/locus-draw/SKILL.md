---
name: locus-draw
description: "Draw C4 architecture, UML classes, sequences, workflows, data models, charts, trees, and schedules in JavaScript. Create editable Excalidraw scenes, PNG or SVG images, and interactive HTML views. Reuse SVGs in scenes."
---

# Locus Draw

Use the [reference index](references/index.md) for a specific diagram type, layout technique or export option.

**Scope and boundaries:**
- Focus on diagram semantics, managed layout, stable element IDs, editable `.excalidraw` scenes, static PNG/SVG images, and self-contained interactive HTML/SVG diagram views.
- Not a general live UI/forms runtime, CAD drafting tool, native slide deck (`.pptx`), or video animation engine—when asked to cross this boundary, flag it explicitly rather than refusing silently.
- Keep the JavaScript module (`.mjs`) as the source. Manual shape edits in `.excalidraw` stay in that scene. Rebuilds use the script.
- Browser PNG export renders at 1× up to `8192 px` per side and `16,777,216 px` total area; check [raster export limits](references/composition-types/reader-checks.md#raster-export-limits) before promising huge single-image exports.

## 1. Identify the requested result

1. Keep the original question, audience, language, notation, symbols, style, format and destination.
2. For an open request, [choose the explanation](references/explanations/index.md) before looking up a diagram type—start there and open `reader-questions.md`, `output-formats.md`, or `visual-forms.md` only for the specific axis still undecided.
   - For each view, finish “After looking, the reader can explain …” before choosing its form. A style reference sets the appearance. It leaves the type open unless the user specifies one.
   - For “How does this system work?”, identify a real initiator, the input and who receives the result. Trace one change through the responsible parts, state and governing rule. Reserve operating steps for “How do I do this?”
   - For a named notation, go straight to its [type page](references/composition-types/index.md). Keep the requested level. A free illustration needs no type.
3. **Ground facts before drawing:** when workspace source code, routes, handlers, DB migrations/schemas, OpenAPI specs, ADRs, or runbooks are accessible, inspect them directly instead of drawing from memory. Ask 1–2 focused questions only when thin context or an unresolved choice changes the explanation (for example, “Do you want to follow one request or see which parts depend on each other?”). Never invent services, columns, states, or edges to round out a diagram—omit unknown optional fields and flag missing required facts explicitly.
4. For a new drawing, continue to step 2. For a preview, build and check only the requested sample. Label any placeholders. For a reusable form, leave instance values blank.

- For existing examples, find the relevant entry in [diagram types](references/composition-types/index.md). Use the `type-<slug>.md` name to locate matching previews and sources in [the installed skill](references/setup/installation.md#locate-the-installed-skill). Check **Diagram examples** in the matching README if available. Report gaps.
- For code guidance, use the type page's **Minimal source** and **Limits** or the relevant [API template](references/diagrams-js/semantic-templates.md).
- Skip installation and rendering when retrieval or explanation completes the request.

<a id="choose-the-diagram-type"></a>

## 2. Choose the view and visible facts

1. For a redraw, preserve the reference composition. For a style sample, carry over only the requested visual features.
   - Keep reading axes, groups, order, adjacency, conclusions and click targets. Repetition in a sketch indicates a pattern unless the count is explicit.
   - Let a pannable canvas grow on both axes. Respect fixed slides, print dimensions and requested page boundaries.
2. For each diagram, look up its notation in [diagram types](references/composition-types/index.md). Use defaults only where the request leaves a choice.
3. Decide what one item represents, what position means and which relationships are real.
4. Choose the level of detail independently of the example. Keep required facts and anything that changes the reader's next action.
   - Title a concept with the relationship it explains and a procedure with the reader's action. Use distinct fields with known sources.
   - Omit unknown optional fields. Flag missing required facts.
   - When comparing alternatives, distinguish open fields, layout and appearance. Keep the shared facts and explicit constraints fixed.

| Reader's question | Start here |
| --- | --- |
| Which software runs where, or where does data go? | [Systems and data](references/composition-types/index.md#systems-and-data), [architecture craft](references/composition-types/craft-architecture.md), and [view conventions](references/composition-types/view-conventions.md) |
| Who owns each step, what happens next, or when? | [Work and time](references/composition-types/index.md#work-and-time), [flowchart craft](references/composition-types/craft-flowchart.md), [state craft](references/composition-types/craft-state-machine.md), and [schedule craft](references/composition-types/craft-schedule.md) |
| Who reports to whom, or what depends on what? | [Relationships and dependencies](references/composition-types/index.md#relationships-and-dependencies) and [data model craft](references/composition-types/craft-data-model.md) |
| How do quantities or shares compare? | [Measurements and comparisons](references/composition-types/index.md#measurements-and-comparisons) |
| How do parts fit or overlap? | [Objects and spatial regions](references/composition-types/index.md#objects-and-spatial-regions) |

- **Ordered handoffs and quality gates** — default to `sequence` for message order. Use swimlanes for ownership, a branching process for decisions and retries, or [view conventions](references/composition-types/view-conventions.md#processes-and-flows) for Kanban WIP and unblocking snapshots.
- **Ordinary workflow cards** — give each step an `action + object` title and 1–2 short bullets in the reader's language, separate decisions from input-producing actions, and label branch conditions or results. Measure every card's height strictly from its actual content (`nodeCard` / `fitCard`)—never equalize step heights across a column, wrap linear steps in heavy decorative phase boxes, or squash vertical branches onto one fixed screen; apply [flowchart and workflow craft](references/composition-types/craft-flowchart.md#ordinary-workflow-cards).
- **Task, skill and capability trees** — start with a [two-sided roadmap tree](references/composition-types/index.md#roadmap-tree) when several branches share one central topic. Read outward from the root. For left-to-right reading, narrow lists or prerequisites, [choose another compact tree](references/diagrams-js/tree-authoring.md).

## 3. Prepare the JavaScript source

1. Follow [package setup](references/setup/installation.md#install-draw) if Draw is missing. Run `npx --no-install locus-draw settings` in the consuming project.
2. Follow an explicit style request first, then [project and user preferences](references/setup/settings.md). For `source: defaults`, use `style: "handwritten"`. Save preferences only on request.
3. Check **Limits** on the type page. Use its minimal example for syntax. Keep all required facts when adapting the composition.

| Goal | Implementation |
| --- | --- |
| Create or redraw a diagram | Choose a [semantic template](references/diagrams-js/semantic-templates.md) when the facts fit, or [compose a scene](references/diagrams-js/authoring.md). Preserve roles, grouping and direction. |
| Share an editable scene and image | Use [scene export](references/diagrams-js/authoring.md#export-a-scene-and-png) for PNG and optional SVG. |
| Deliver a self-contained interactive view | Use `new Scene({ target: "t3-html" })` with `scene.toHtml()` or `scene.writeHtml()`. See [HTML export](references/diagrams-js/authoring.md#export-self-contained-html). |
| Place a finished SVG in another scene | Follow [SVG reuse](references/diagrams-js/authoring.md#reuse-an-svg-diagram). |

- If `settings` reports libraries or packs, or a companion skill applies, inspect the relevant conventions. Otherwise skip library commands.
  - The settings output includes conventional libraries. Inspect each relevant library with `npx --no-install locus-draw library show <name> --json`. Read `guidancePath` when present.
  - Only import trusted modules. Discovery alone never authorizes executing code from an untrusted checkout.
  - Prefer trusted library components, themes and `AssetRegistry.fromConfig()` packs. Keep Draw responsible for layout, routing, export and verification.

## 4. Compose and build

For new or substantially revised sources, [record the choice](references/explanations/index.md#source-record) in comments. Check the [build caption](references/explanations/index.md#build-caption) separately on new examples.

1. For a requested comparison, follow [Explore diagram variants](references/composition-types/compare-variants.md). Otherwise build one suitable design.
2. Set [style and colors](references/diagrams-js/style.md) before measuring. Follow [layout and routing](references/diagrams-js/layout.md), [callouts](references/diagrams-js/callouts.md), and [scene checks](references/diagrams-js/checks.md). Keep [C4 roles and boundaries](references/composition-types/view-conventions.md#c4-composition-and-ownership) intact.
3. Preserve requested symbols. For an unfamiliar icon, check [common IDs](references/setup/icon-catalog.md) before a bounded English search. Keep the requested language on the canvas.
4. Test the longest label with the chosen font. Define real links, keep the entry visible and trace the path to the outcome. Label actions, branch outcomes and payloads.
5. Build the requested output and inspect the diagnostics. For living data, shared components or JS scripts over 150 nonblank lines, follow [the JS split rules](references/diagrams-js/modular-architecture.md).

## 5. Check and hand over

1. For a finished diagram, answer the original question from the visible canvas alone.
   - Show required facts and guards even when the inspector is closed.
   - Check totals, labels, language and legend against the source.
2. For drafts, mark samples and unknowns. For blank forms, check that fields are clear and usable.
3. Inspect every page or interactive view at its intended size. For a pannable canvas use Fit for orientation, then inspect each region at reading zoom.
4. Read each view on its own. Trace required paths from entry to outcome, including any return to the caller. Follow each branch in the direction drawn and check for shortcuts around required steps. Verify payloads and requested click targets.
5. Apply the [reader checks](references/composition-types/reader-checks.md) at the intended size. Inspect the editable scene separately when requested.
   - Rebuild repairs from source. If a limit forces a split or loss of facts, explain the options and get agreement before changing scope.
6. Report checks actually performed and any gaps. Deliver only the requested stage.
   - Stop at a requested preview or comparison. If the user delegates the choice and asks for a final result, choose and finish.
   - For finished diagrams include the source, outputs and rebuild command. Keep illustrations beside their document by project convention.
   - Pass spatial requirements and agreed deviations to any reviewer.

### When to stop

For a quick sketch, stop at the first clear result. Normally, review once and make any necessary corrections together. For a presentation or publication, take a second pass only if it would materially improve the result.

One visual review and any corrections made together count as one iteration. Respect the user's limit for this drawing. Rerun automated checks after changes. They do not count as visual reviews. By default, `scene.export()` requires a fresh directory for each attempt (`OUTPUT_EXISTS`). Iterate in a temporary scratch subfolder (such as `out/attempt-1`) and publish only the accepted output beside the deliverable rather than leaving numbered attempt directories behind.

Accept minor bends or uneven spacing when labels are readable, connections and directions are clear, and the drawing meets the request. If layout preferences remain disputed after two visual passes, hand over the clean editable `.excalidraw` scene and invite direct adjustment in Excalidraw rather than regenerating in a loop. Report any remaining material issues and say if the revised image was not visually checked.
