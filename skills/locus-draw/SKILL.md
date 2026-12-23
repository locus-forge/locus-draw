---
name: locus-draw
description: "Create editable Excalidraw scenes and PNG or SVG images from PlantUML or JavaScript/TypeScript. Reuse SVG diagrams in JS/TS scenes. Use for C4 architecture, processes, sequences, state machines, data models, roadmap trees, and schedules."
---

# Locus Draw

Use the [reference index](references/index.md) for a specific question, diagram or authoring method.

## 1. Identify the requested result

1. Keep the original question, audience, language, notation, symbols, style, format and destination.
2. For an open request, [choose the explanation](references/explanations/index.md) before looking up a diagram type. Start with any specified question, output format or visual form.
   - For each view, finish “After looking, the reader can explain …” before choosing its form. A style reference sets the appearance. It leaves the type open unless the user specifies one.
   - For “How does this system work?”, identify a real initiator, the input and who receives the result. Trace one change through the responsible parts, state and governing rule. Reserve operating steps for “How do I do this?”
   - For a named notation, go straight to its [type page](references/composition-types/index.md). Keep the requested level. A free illustration needs no type.
3. Use the supplied context to resolve open choices. Ask one focused question only when an unresolved choice changes the explanation. For example, “Do you want to follow one request or see which parts depend on each other?”
4. For a new drawing, continue to step 2. For a preview, build and check only the requested sample. Label any placeholders. For a reusable form, leave instance values blank.

- For existing examples, find the relevant route in [diagram types](references/composition-types/index.md). Use the `type-<slug>.md` name to locate matching previews and sources in [the installed skill](references/setup/installation.md#locate-the-installed-skill). Check **Diagram examples** in the matching README if available. Report gaps.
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
| Which software runs where, or where does data go? | [Systems and data](references/composition-types/index.md#systems-and-data) and [view conventions](references/composition-types/view-conventions.md) |
| Who owns each step, what happens next, or when? | [Work and time](references/composition-types/index.md#work-and-time) |
| Who reports to whom, or what depends on what? | [Relationships and dependencies](references/composition-types/index.md#relationships-and-dependencies) |
| How do quantities or shares compare? | [Measurements and comparisons](references/composition-types/index.md#measurements-and-comparisons) |
| How do parts fit or overlap? | [Objects and spatial regions](references/composition-types/index.md#objects-and-spatial-regions) |

- **Kanban capacity** — show the snapshot time and counts against known limits. Count blocked items toward the active limit.
- **Unblocking work on that board** — add each blocked item, its blocker, known owner and next action.
- **Ordered handoffs and quality gates** — default to `sequence` for message order. Use swimlanes for ownership or a branching process for decisions and retries.
- **Task, skill and capability trees** — start with a [two-sided roadmap tree](references/composition-types/index.md#roadmap-tree) when several branches share one central topic. Read outward from the root. For left-to-right reading, narrow lists or prerequisites, [choose another compact tree](references/diagrams-js/tree-authoring.md).

### Ordinary workflow cards

Start with the reader and the question. Use a matching example or library pattern when it fits.
Keep the conventions of a requested notation such as C4. For a plain process, start simple.

- For one run, show the trigger and input, who chooses the route and why, and where each relevant outcome goes. For a cycle, show one turn and its repeat condition. Preserve independent triggers. Start and end symbols are optional unless the notation requires them.
- Give each step a title with an action and its object in the reader's language.
- Use one or two short bullets for what matters at that step. Put the actor once above the group when ownership matters.
- Label each arrow with the result passed on or the condition for taking that path. Distinguish the outcomes. Put an optional setting with the input that carries it and show where it takes effect.
- Omit extra headers, repeated roles, technical parameters, methods, commands and code references unless requested.
- Prefer wide rectangular cards. Measure the longest bullet in its actual font. Keep it on one line when possible.
  Compute every card's height from its actual content — never equalize step heights across a column or wrap linear steps in heavy decorative phase boxes.
  Let a branching process grow along its natural vertical or pannable axis at reading scale instead of squashing forks onto one fixed screen.
  Check readability with several adjacent steps visible. Adjust spacing and scale before narrowing cards or shrinking text.

For example, **Check the delivery package** tells the reader what to do.
“Confirm that the model and settings are present” and “Stop if a file is missing” explain the check.
The success arrow carries “Complete package” to **Publish the package**.

## 3. Select the route

- For native PlantUML, use the type's PlantUML page and skip Draw setup.
  - For a comparison, [choose the variants](references/composition-types/compare-variants.md) before rendering.
  - Render each requested [PNG](references/diagrams-plantuml/authoring.md#native-png) or [SVG](references/diagrams-plantuml/authoring.md#native-svg) directly, then follow step 5.
- If Draw is needed and missing, follow [package setup](references/setup/installation.md#install-draw) in the consuming project.

1. Run `npx --no-install locus-draw settings` in the consuming project.
2. Resolve `method` and `style` independently using [settings](references/setup/settings.md). For each, follow the explicit request, then project and user preferences.
   - For keys with `source: defaults`, use `js` for method and `handwritten` for style. The CLI reports `text` and `plantuml` for compatibility.
   - Save preferences only on request.
3. Check **Limits** on the selected route’s page. Use minimal examples for syntax. Preserve the required facts even if you need a different composition.

| Source or goal | Route |
| --- | --- |
| Existing `LM_*` macro calls or schema-v1 JSON | Use [legacy sources](references/legacy/index.md). |
| Ordinary PlantUML, including [details and sources](references/diagrams-plantuml/details.md) in comments | [Transfer](references/diagrams-plantuml/authoring.md) the composition as written. Comment-only `LM_Details` and `LM_Sources` stay on this route. |
| Author or redraw in JS/TS | Use [semantic templates](references/diagrams-js/semantic-templates.md) when the facts fit or [compose a scene](references/diagrams-js/authoring.md). Preserve roles, grouping and direction during conversion. |
| Self-contained interactive HTML/SVG | Use `new Scene({ target: "t3-html" })` with `scene.toHtml()` or `scene.writeHtml()`. See [HTML export](references/diagrams-js/authoring.md#export-self-contained-html). |
| Place a finished SVG in another scene | Follow [SVG reuse](references/diagrams-js/authoring.md#reuse-an-svg-diagram). |

- If `settings` reports libraries or packs, or a companion skill applies, inspect the relevant conventions. Otherwise skip library commands.
  - The settings output includes conventional libraries. Inspect each relevant library with `npx --no-install locus-draw library show <name> --json`. Read `guidancePath` when present.
  - Only import trusted modules. Discovery alone never authorizes executing code from an untrusted checkout.
  - Prefer trusted library components, themes and `AssetRegistry.fromConfig()` packs. Keep Draw responsible for layout, routing, export and verification.

## 4. Compose and build

For new or substantially revised sources, [record the choice](references/explanations/index.md#source-record) in comments. Check the [build caption](references/explanations/index.md#build-caption) separately on new examples.

1. For a requested comparison, follow [Explore diagram variants](references/composition-types/compare-variants.md). Otherwise build one suitable design.
2. Follow the [authoring method](references/index.md#choose-an-authoring-method) for layout, style and checks.
   Set the style before measuring. Keep [C4 roles and boundaries](references/composition-types/view-conventions.md#c4-composition-and-ownership) intact.
3. Preserve requested symbols. For an unfamiliar icon, check [common IDs](references/setup/icon-catalog.md) before a bounded English search. Keep the requested language on the canvas.
4. Test the longest label with the chosen font. Define real links, keep the entry visible and trace the path to the outcome. Label actions, branch outcomes and payloads.
5. Build the requested output and inspect the diagnostics. For living data, shared components or JS scripts over 150 nonblank lines, follow [the JS split rules](references/diagrams-js/authoring.md#separate-data-rendering-and-html-chrome).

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

One visual review and any corrections made together count as one iteration. Respect the user's limit for this drawing. Rerun automated checks after changes. They do not count as visual reviews.

Accept minor bends or uneven spacing when labels are readable, connections and directions are clear, and the drawing meets the request. Report any remaining material issues and say if the revised image was not visually checked.
