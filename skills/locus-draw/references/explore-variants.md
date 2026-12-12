# Explore diagram variants

## 1. Identify what the user wants to choose

- Use the question, required facts and route from [steps 2 and 3 of Locus Draw](../SKILL.md#choose-the-diagram-type).
- Preserve required content, language and all explicit constraints on axes, grouping, continuity and click targets.
- Match the requested number of candidates. Otherwise compare only distinct, useful choices, often two or three.

| Open decision | Keep fixed | Vary |
| --- | --- | --- |
| Which facts to show | Question, underlying records, known values and required facts | Optional fields or aggregation. Label partial samples, unknowns and omissions. |
| How to organize the same facts | IDs, labels, statuses, values and real relationships | Permitted layouts, reading order or grouping |
| How an agreed composition should look | Visible facts, wording, grouping and arrangement | Only requested visual properties. Refit text without changing the arrangement. |

- For combined choices, identify each difference and its effect. Avoid extra rounds unless the user asks for them.
- For an open card design, use one representative record across drafts. Show where each field comes from. Treat placeholders as unverified.

## 2. Pick distinct candidates

- For example, compare two levels of detail on a Kanban board. Keep the required counts and limits. Add blocker, owner and next action to the operational view.
- For layout choices, choose forms that answer the same question in different ways.
  - For a hierarchy, compare a horizontal `open-leaf` tree, `layout.wbsTree` columns or an indented task list. Use a `slim-card` only for a useful extra fact. Follow [compact label guidance](tree-authoring.md#write-clear-single-line-node-titles) when wording is open.
  - For a process, compare only suitable forms from [diagram types](diagram-types.md). Check the [template limits](semantic-templates.md) before choosing bands or lanes.
- For a style comparison, preserve the arrangement. When comparing [JS typography](javascript-authoring.md#choose-the-appearance), remeasure each font and keep the same labels.
- For one preview, check the draft in step 3, then deliver it without a comparison.

## 3. Render and check each candidate

1. Use the chosen route, style and library settings for each design. Build in separate locations using the requested format and scale.
2. Inspect the actual result using [the route checks](checks.md). Verify the facts and interactions relevant to the decision.
3. Inspect `diagnostics.json` when available. Check JS scenes with `inspectSceneQuality` before discarding in-memory metadata.
   - Set `annotatedCards: true` only for cards with substantive annotations. It changes area thresholds. The label check is independent.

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

### Automated quality checks and self-repair

| Code | What it catches | Bounded auto-repair (1–2 passes) |
| --- | --- | --- |
| `TEXT_WIDTH_OVERFLOW` *(in `diagnostics.json`)* | Text wraps or overflows its allocated box | Measure with `measureText(..., { metrics: "handwritten" })` or widen pill padding. |
| `AREA_PER_NODE` | Bloated cards (`> 75k px²/node` compact, `> 110k` annotated) | Use `annotatedCards: true` for annotated cards. Simplify card form or tighten gaps only when that choice is open. Retain requested frames and content. |
| `EFFECTIVE_READABILITY_FLOOR` | Wide canvas shrinks primary text below `11.5 px` (fail `< 9.5 px`) at `targetDisplayWidth` (default `728 px`) | For fixed-width output, adjust spacing/type or choose another layout only if it preserves the request. For panning, verify text at reading zoom. |
| `ASPECT_RATIO_EXTREME` | Canvas wider than `2.8:1` or overly tall/skinny | Check delivery constraints. Retain requested wide/tall grouping on a pannable canvas. Change the layout only when that choice is open. |
| `DESCRIPTION_REPEATS_TITLE` | Card description/bullet repeats its own title (`containment ≥ 0.50`) | Strip redundant bullets and switch to single-line nodes, or replace with distinct metadata (owner, metric, SLA). |
| `MICRO_ICON_LEGIBILITY` | Complex SVG illustration rendered `< 24 px` | Drop decorative leaf icons (`icons: "none"`), keep detailed SVGs `≥ 26 px` (`slim-card`), or use native status dots/glyphs. |
| `LABEL_WORD_BUDGET` | Long labels (warning above 8 words maximum or 5.5 words on average) | Shorten only open wording using [compact label guidance](tree-authoring.md#write-clear-single-line-node-titles). Retain required full titles, IDs and conclusions, recording an inapplicable heuristic. |

- Inspect the actual rendered candidates after repairs. Check alignment, curves, hierarchy and the answer visible to the reader.
- For PNG output, open the PNGs. For interactive HTML, inspect the rendered view and test requested interactions.

## 4. Compare and recommend

1. Present the candidates together in the available display format. Label each by the difference the user is choosing.
2. For each, state what a reader can answer, what they lose, and any missing facts. Include dimensions, footprint and the quality score where applicable.
3. Recommend the best fit for the reader's decision and give the tradeoff that could change it.

## 5. Stop or finish as requested

- **Comparison only** — stop after the comparison and recommendation.
- **User chooses** — ask which option or combination to use. Wait before making the final version.
- **Agent chooses and finishes** — apply the recommendation without another approval step.
- **Final delivery** — populate the chosen design from verified inputs, recheck it and deliver the requested format, source and rebuild command. Save a reusable helper only when requested.
