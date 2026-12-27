---
name: locus-draw
description: "Create editable Excalidraw scenes, PNG/SVG images, and interactive HTML/SVG views from PlantUML or JS/TS. Reuse SVGs in scenes. Use for C4 architecture, flowcharts, processes, sequences, ERDs, state machines, trees, and schedules; not live UI, CAD, or slide decks."
---

# Locus Draw

Draw produces diagrams and editable scenes. UI runtimes, CAD, slide files and video are out of scope.
Source regeneration is one-way. Manual edits in an exported scene stay there. Protect them before rebuilding.

## Instructions

1. **Define the reader's task.** Preserve audience, language, notation, symbols, style, destination and format. Check prior diagrams, feedback, code, schemas, decisions and contracts.
   For each explanation finish “After looking, the reader can explain …” and name the visible evidence. Identify a plausible wrong reading.
   For system behavior, trace a real input through its owners, conditions, state changes and returns. Separate proposed changes from working paths.
   Flag missing required facts. Omit unknown optional facts. Never invent participants or connections to fill space. Ask only about gaps that change the result.
   - **Read** For lookup → [index](references/index.md) → Match `type-<slug>.md` to [installed](references/setup/installation.md#locate-the-installed-skill) sources, PNGs and README. Report gaps.
   - **Read** For an open question → [choose the explanation](references/explanations/index.md) → Resolve the question, form or medium that remains open.
   - **Read** For a named type or example → [diagram types](references/composition-types/index.md) → Keep its level. Find the minimal source and limits.
   - **Result** A supported answer per view and the evidence it needs.
   - **Next** For retrieval or guidance, answer and stop without setup. Otherwise go to step 2. Limit previews to the requested sample. Leave reusable forms blank.

<a id="choose-the-diagram-type"></a>

2. **Choose the view before the layout.** On a faithful redraw keep axes, groups, order, adjacency, conclusions and click targets. A style sample sets appearance only.
   When a system or question changes, keep explicit constraints and reconsider the composition. Never infer scope from repeated sample items.
   Trace stages down by default. Put helpers alongside. Preserve branches, loops and requested axes. Snap for alignment. Never pack repeated tiles to fill a frame. Allow pan unless fixed.
   Use a sequence for message order, swimlanes for ownership, a branching flow for choices and a chart for quantities. Link complementary views by the same entity or event.
   - **Read** For a diagram → [type lookup](references/composition-types/index.md) → Choose the type and relevant craft guide. Free illustrations need no type.
   - **Read** For systems or processes → [view conventions](references/composition-types/view-conventions.md) → Label calls from the actual caller and data by payload.
   - **Read** For steps → [workflow cards](references/composition-types/craft-flowchart.md#ordinary-workflow-cards) → Measure each card. Show the condition at its branch.
   - **Read** For alternative designs → [compare variants](references/composition-types/compare-variants.md) → Hold the facts and explicit constraints fixed.
   - **Result** Reading path, shared identities, visual evidence and scope per diagram.
   - **Next** Proceed to 3 or return to 1 for missing evidence.

3. **Select the authoring route.** For native PlantUML skip Draw setup. Otherwise run `npx --no-install locus-draw settings` in the consuming project once Draw is available.
   Resolve method and style independently. Respect explicit requests, then project and user settings. Default to JS and handwritten with the auto-layout exception in settings.
   Save preferences only on request. For relevant libraries use `npx --no-install locus-draw library show <name> --json` and read `guidancePath` when present.
   Prefer trusted components, themes and packs. Discovery never authorizes importing untrusted modules.
   - **Read** When Draw is missing → [installation](references/setup/installation.md) → Resolve the package in the consuming project.
   - **Read** For Draw preferences → [settings](references/setup/settings.md) → Apply overrides and the route-fit rules.
   - **Read** For actual `LM_*` calls or schema-v1 JSON → [legacy sources](references/legacy/index.md) → Preserve their route. Comment-only details remain ordinary PlantUML.
   - **Read** For PlantUML → [transfer or native](references/diagrams-plantuml/authoring.md) → Check type limits and preserve the composition.
   - **Read** For JS/TS or interactive HTML/SVG → [authoring](references/diagrams-js/authoring.md) → Use a fitting template or Scene. Check HTML export and SVG reuse where relevant.
   - **Result** Supported method, style and deliverables.
   - **Next** Go to 4. Seek agreement before losing required facts or changing scope. For native PlantUML, render directly and go to 5.

4. **Compose and build.** Follow the selected route. Check for automatic credits before adding a visible caption.
   Keep symbols, guards and IDs. Measure the longest label. Omit redundant titles, page counts and frames that only name the host.
   - **Read** For new or substantially changed sources → [record the choice](references/explanations/index.md#source-record) → Add source comments.
   - **Read** For unfamiliar icons → [icon catalog](references/setup/icon-catalog.md) → Check known IDs before a narrow English search.
   - **Read** For the chosen route → [authoring guides](references/index.md#choose-an-authoring-method) → Apply layout, style and output checks for that route.
   - **Read** For shared components, changing data or JS over 150 nonblank lines → [module split](references/diagrams-js/modular-architecture.md) → Keep data and rendering separate.
   - **Read** Before promising a large PNG → [raster limits](references/composition-types/reader-checks.md#raster-export-limits) → Check dimensions and area at 1×.
   - **Result** Requested scenes and exports, plus build diagnostics.
   - **Next** Fix build faults in source and use a fresh output directory. Continue to 5 with the actual output.

5. **Check what the reader can recover.** Read each view alone with details closed. Trace each required branch and return. Check totals, claims, symbols and links against sources.
   Use Fit for orientation, then inspect every region at reading zoom or at the requested fixed size. Verify editable bindings separately. Mark samples and unknowns.
   - **Read** Before delivery → [reader checks](references/composition-types/reader-checks.md) → Apply the acceptance checks and resolve competing interpretations.
   - **Gate** For substantive explanations get a fresh reading when authorized. Collect visible evidence before revealing intent or sources. Then check all affected views and constraints.
   - **Result** A supported reading, actual checks and any untested step or unresolved ambiguity.
   - **Next** Correct facts in 1, form in 2 or drawing in 4. Follow the stopping rules below. Deliver only the requested stage, with sources, outputs and rebuild command for final work.

## When to stop

Stop at the requested preview or comparison. For a quick sketch stop at the first clear result. Respect the user's limit. Normally group repairs into one visual pass.
For publication use a second pass only for material improvements. Recheck repairs and linked views that share the fault. Automated checks do not count as visual passes.
Keep attempts in temporary folders to avoid `OUTPUT_EXISTS`. Keep accepted illustrations beside the document. Accept minor bends with clear directions and readable labels.
After two passes report remaining issues and offer an editable scene for disputed layout. Say which revision was inspected. Never claim an independent check that did not occur.
