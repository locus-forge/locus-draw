# Check JavaScript scenes

Inspect `diagnostics.json` when available. Check JS scenes with `inspectSceneQuality` before discarding in-memory metadata.

Set `annotatedCards: true` only for cards with substantive annotations. It changes area thresholds. The label check is independent.

```js
import { inspectSceneQuality } from "@locus-forge/locus-draw";

const report = inspectSceneQuality(scene);
if (!report.ok) {
  console.warn(report.score, report.findings);
}
```

- Pass `targetDisplayWidth` or `targetDisplayHeight` only for a known display constraint. Each omitted axis is unconstrained. Use `frameBudget` for explicit bounds on content. Never copy a preview pane's width into these options just because it showed the diagram.
- When inspecting `scene.elements` or serialized `.excalidraw` JSON directly, match `element.type === "rectangle"` for shapes created with `scene.rect()` (`ellipse`, `diamond`, `line`, `arrow`, and `text` match their `Scene` method names).
- `LOW_READABILITY_SCALE` in `sequence.interaction` and `flow.band` estimates text size when the whole drawing is fitted to 1280 px. This sample sets no canvas limit. The band hint's `split` applies only when a fixed output needs it. Check the actual reading scale and preserve participants, conditions and explanatory labels.
- For a pannable canvas, check each region at reading zoom. With no display or frame limit, text is graded at native scale. Shape carries no penalty and spacing findings are advisory. Keep collision, binding and text-fit checks.
- Preserve requested content, labels and spatial constraints when repairing the scene. Report inapplicable checks.

## Quality checks and repairs

| Code | What it catches | Suggested repair |
| --- | --- | --- |
| `TEXT_WIDTH_OVERFLOW` *(in `diagnostics.json`)* | Text wraps or overflows its allocated box | Measure with `measureText(..., { metrics: "handwritten" })` or widen pill padding. |
| `AREA_PER_NODE` | Bloated cards (`> 75k px²/node` compact, `> 110k` annotated) | Use `annotatedCards: true` for annotated cards. Simplify card form or tighten gaps only when that choice is open. Retain requested frames and content. |
| `EFFECTIVE_READABILITY_FLOOR` | Wide canvas shrinks primary text below `11.5 px` (fail `< 9.5 px`) at the requested display size | For fixed-width output, adjust spacing/type or choose another layout only if it preserves the request. For panning, verify text at reading zoom. |
| `ASPECT_RATIO_EXTREME` | Canvas wider than `2.8:1` or overly tall/skinny | Check which axis is constrained and preserve the reading path. An open canvas needs no aspect correction. |
| `DESCRIPTION_REPEATS_TITLE` | Card description/bullet repeats its own title (`containment ≥ 0.50`) | Strip redundant bullets and switch to single-line nodes, or replace with distinct metadata (owner, metric, SLA). |
| `MICRO_ICON_LEGIBILITY` | Complex SVG illustration rendered `< 24 px` | Drop decorative leaf icons (`icons: "none"`), keep detailed SVGs `≥ 26 px` (`slim-card`), or use native status dots/glyphs. |
| `LABEL_WORD_BUDGET` | Long labels (warning above 8 words maximum or 5.5 words on average) | Shorten only open wording using [compact label guidance](tree-authoring.md#write-clear-single-line-node-titles). Retain required full titles, IDs and conclusions, recording an inapplicable heuristic. |

- Follow [When to stop](../../SKILL.md#when-to-stop). During each visual review, check the rendered result for alignment, curves, hierarchy and the answer visible to the reader.
- For PNG output, open the PNGs. For interactive HTML, inspect the rendered view and test requested interactions.

Follow each [connector](layout.md#connections-and-routing) between its intended endpoints.
When an arrow must move with a card, inspect its bindings or test the move in the editor:
pass `{ requireBoundArrows: true }` to `assertNativeBindings(scene.elements, { requireBoundArrows: true })`
so active arrows missing `startBinding` or `endBinding` fail explicitly (by default
`assertNativeBindings` validates present bindings and skips unbound arrows).
Apply the [reader checks](../composition-types/reader-checks.md) at delivery size.

## Verify reusable submodules

Before integrating a Tier 3b `place*(scene, data, opts) => { id, block, ports, details }`
submodule (or accepting one from a delegated worker), run one self-contained check script
(`verify-module.mjs`) covering six invariants:

1. **Origin and ownership:** built at `(0, 0)`, and `mod.block.elements` contains every element appended to `scene.elements`.
2. **Live port bounds:** after `translate(mod.block, dx, dy)` and after wrapping in `layout.section(...)` and moving the section, every `ports[k].bounds` matches `boundsFor([ports[k].bindingTarget])` within `1e-6`.
3. **Bound probe arrows:** connecting a probe `layout.pill` to every port with `layout.connectRouted(..., { bindings: true })` passes `assertNativeBindings(scene.elements, { requireBoundArrows: true })`.
4. **Dual-instance HTML isolation:** placing two instances (`idPrefix: "m1"`, `"m2"`) on one `Scene` produces zero `HTML_*` diagnostics from `scene.renderHtml({ details })`.
5. **Text fit by target** — run `inspectSceneQuality(scene, { reportFitOverflow: true })` for each supported style.
   Apply `targetDisplayWidth: 712` and `frameBudget: { maxWidth: 712 }` only to a module intended for the `t3-html` content width.
   A handwritten style by itself imposes no frame. Resolve hard errors for the requested target.
6. **Isolated preview:** write `scene.excalidraw` and `preview.html` (or PNG) for quick visual inspection.
