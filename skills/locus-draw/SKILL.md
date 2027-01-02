---
name: locus-draw
description: "Draw C4, UML classes, sequences, workflows, data models, charts, trees and schedules in JavaScript. Export editable Excalidraw scenes, PNG, SVG and interactive HTML. Reuse SVGs."
---

# Locus Draw

Draw editable diagrams and slide images. Exclude UI runtimes, CAD, native decks and video.
Keep JS (`.mjs`) for C4/UML. Route explicit PlantUML/`.puml` (and HTML) to `locus-draw-puml`, others to their tools.
Save manual scene edits separately before rebuilding.

## Instructions

1. **Define the reader's task.** Keep audience, language, notation, symbols, style, format and destination. Check prior diagrams, feedback, code, schemas, decisions and contracts.
   Name the answer, visible evidence and a plausible wrong reading.
   For system behavior, trace a real input through its owners, conditions, state changes and returns. Separate proposed changes from working paths.
   Flag required gaps. Omit unknown optional facts. Never invent participants or links. Ask only about gaps that change the result.
   - **Read** For lookup → [index](references/index.md) → Match `type-<slug>.md` to [installed](references/setup/installation.md#locate-the-installed-skill) files. Report gaps.
   - **Read** For an open question → [choose the explanation](references/explanations/index.md) → Resolve open question, form or medium.
   - **Read** For a named type → [diagram types](references/composition-types/index.md) → Keep its level; find minimal source and limits.
   - **Read** For C4 or diagram audit → [C4 review](references/composition-types/c4-review.md) and [reader checks](references/composition-types/reader-checks.md) → Audit without builds.
   - **Result** Supported answer per view and required evidence.
   - **Next** For guidance, lookup or read-only review, answer without setup or builds and stop. Else go to 2. Keep previews to the requested sample and forms blank.

<a id="choose-the-diagram-type"></a>

2. **Plan the composition before layout.** On a faithful redraw keep axes, groups, order, adjacency, conclusions and click targets. A style sample sets appearance only.
   Reconsider layout if the question or system changes. Keep explicit constraints. Repetition does not set scope.
   Default to an open canvas for charts and diagrams. Keep zoom and scroll. A preview sets no canvas width.
   Use one view for simple answers. Keep labels near their facts. Link regions for a long path and views for distinct questions.
   Follow the main path down, or right when clearer. Keep branches, returns and requested axes. Never pack cards into a grid to fit a screen.
   Use swimlanes for ownership, branching flows for choices and charts for quantities. Label calls from the actual caller and data by payload.
   - **Read** For slides → [presentation slide](references/explanations/output-formats.md#presentation-slide) → Fit each in one frame without zoom or scrolling.
   - **Read** For systems, processes or complex views → [view conventions](references/composition-types/view-conventions.md) → Choose regions, scale and links.
   - **Read** For a diagram → [type lookup](references/composition-types/index.md) → Choose the type and craft guide. Skip for free illustrations.
   - **Read** For C4 → [C4 views and review](references/composition-types/c4-review.md) → Choose scope, reuse identities and show the key.
   - **Read** For message order → [sequence](references/diagrams-js/type-sequence.md) → Use classic lifelines and keep guards visible.
   - **Read** For C4 components → [architecture](references/composition-types/craft-architecture.md#component-changes) → Equal box size. Put changed route first, then alternatives.
   - **Read** For steps → [workflow cards](references/composition-types/craft-flowchart.md#ordinary-workflow-cards) → Measure each card. Show branch conditions.
   - **Read** For alternative designs → [compare variants](references/composition-types/compare-variants.md) → Hold facts and constraints fixed.
   - **Result** Reading path, scope, essential labels and shared identities per view.
   - **Next** Stop for read-only review. Proceed to 3 or return to 1 for missing evidence.

3. **Prepare the JavaScript source.** Run `npx --no-install locus-draw settings` once Draw is available.
   Follow explicit style requests, then project and user settings. Otherwise use print for C4 and sequences, `handwritten` elsewhere.
   Save preferences only on request. For libraries run `npx --no-install locus-draw library show <name> --json` and read `guidancePath` when present.
   Prefer trusted components, themes and packs. Discovery never authorizes importing untrusted modules.
   - **Read** When Draw is missing → [installation](references/setup/installation.md) → Resolve Draw in the consuming project.
   - **Read** For Draw preferences → [settings](references/setup/settings.md) → Set style before measuring.
   - **Read** For JS or HTML/SVG → [authoring](references/diagrams-js/authoring.md) → Pick a template or Scene; separate primitives, elements and containers.
   - **Result** JavaScript source plan, style and deliverables.
   - **Next** Go to 4. Agree before losing required facts or changing scope.

4. **Compose and build.** Run the module in the consuming project. Save originals before previews. Check automatic credits before adding a caption.
   Keep symbols, guards and IDs. Measure the longest label. Omit repeated host titles and page counts.
   - **Read** For new or revised sources → [record the choice](references/explanations/index.md#source-record) → Add source comments.
   - **Read** For unfamiliar icons → [icon catalog](references/setup/icon-catalog.md) → Check known IDs before a narrow English search.
   - **Read** For scenes or charts → [layout](references/diagrams-js/layout.md) → Wrap containers (`scene.module`, `layout.section`); connect ports.
   - **Read** For modules, shared parts, changing data or JS > 150 lines → [module split](references/diagrams-js/modular-architecture.md) → Place, connect and export in one entry.
   - **Read** Before promising a large PNG → [raster limits](references/composition-types/reader-checks.md#raster-export-limits) → Check dimensions and area at 1×.
   - **Result** Requested scenes, exports and build diagnostics.
   - **Next** Fix build faults in source with a fresh output directory. Go to 5 with the actual output.

5. **Check what the reader can recover.** Read each view alone with details closed. Trace the entry, branches, effect and returns. Check totals, claims, symbols and links against sources.
   Link previews to originals. Use Fit for orientation. Check regions at reading zoom and slides at presentation size. Verify bindings separately. Mark samples and unknowns.
   - **Read** Before delivery → [reader checks](references/composition-types/reader-checks.md) and [checks](references/diagrams-js/checks.md) → Check meaning and containers.
   - **Gate** For substantive explanations get a fresh reading when authorized. Collect visible evidence before revealing intent or sources. Then check all affected views and constraints.
   - **Result** A supported reading, actual checks and any untested step or unresolved ambiguity.
   - **Next** Repair facts in 1, form in 2 or drawing in 4. Follow the stop rules. Deliver only the requested stage. Include sources, outputs and rebuild command for final work.

## When to stop

Stop at the requested preview or comparison. For a quick sketch, stop at the first clear result. Respect user limits. Group repairs into one visual pass.
For publication use a second pass only for material improvements. Recheck repairs and linked views that share the fault. Automated checks are not visual passes.
Keep attempts in scratch folders to avoid `OUTPUT_EXISTS`. Keep accepted figures beside the document. Accept minor bends with clear directions and readable labels.
After two passes report remaining issues and offer the editable scene. Name the checked revision. Report only actual checks.
