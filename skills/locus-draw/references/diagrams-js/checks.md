# Check JavaScript scenes

Inspect `diagnostics.json` when available. Check JS scenes with `inspectSceneQuality` before discarding in-memory metadata.

Set `annotatedCards: true` only for cards with substantive annotations. It changes area thresholds. The label check is independent.

```js
import { inspectSceneQuality } from "@locus-forge/locus-draw";

const report = inspectSceneQuality(scene, { targetDisplayWidth: 728 });
if (!report.ok) {
  console.warn(report.score, report.findings);
}
```

- Set `targetDisplayWidth` to the delivery width for a fixed image. The `728` example is illustrative.
- For a pannable canvas, check each region at reading zoom. Treat global aspect and readability scores as advisory. Keep collision, binding and text-fit checks.
- Preserve requested content, labels and spatial constraints when repairing the scene. Report inapplicable checks.

## Quality checks and repairs

| Code | What it catches | Suggested repair |
| --- | --- | --- |
| `TEXT_WIDTH_OVERFLOW` *(in `diagnostics.json`)* | Text wraps or overflows its allocated box | Measure with `measureText(..., { metrics: "handwritten" })` or widen pill padding. |
| `AREA_PER_NODE` | Bloated cards (`> 75k px²/node` compact, `> 110k` annotated) | Use `annotatedCards: true` for annotated cards. Simplify card form or tighten gaps only when that choice is open. Retain requested frames and content. |
| `EFFECTIVE_READABILITY_FLOOR` | Wide canvas shrinks primary text below `11.5 px` (fail `< 9.5 px`) at `targetDisplayWidth` (default `728 px`) | For fixed-width output, adjust spacing/type or choose another layout only if it preserves the request. For panning, verify text at reading zoom. |
| `ASPECT_RATIO_EXTREME` | Canvas wider than `2.8:1` or overly tall/skinny | Check delivery constraints. Retain requested wide/tall grouping on a pannable canvas. Change the layout only when that choice is open. |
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
5. **Dual-metrics width budget:** checking both `{ style: "handwritten" }` and `{ target: "t3-html" }` via `inspectSceneQuality(scene, { reportFitOverflow: true, targetDisplayWidth: 712, frameBudget: { maxWidth: 712 } })` reports zero hard errors.
6. **Isolated preview:** write `scene.excalidraw` and `preview.html` (or PNG) for quick visual inspection.
