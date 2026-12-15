# Explore diagram variants

## 1. Identify what the user wants to choose

- Use the question, required facts and route from [steps 2 and 3 of Locus Draw](../../SKILL.md#choose-the-diagram-type).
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
  - For a hierarchy, compare a horizontal `open-leaf` tree, `layout.wbsTree` columns or an indented task list. Use a `slim-card` only for a useful extra fact. Follow [compact label guidance](../diagrams-js/tree-authoring.md#write-clear-single-line-node-titles) when wording is open.
  - For a process, compare only suitable forms from [diagram types](index.md). Check the [template limits](../diagrams-js/semantic-templates.md) before choosing bands or lanes.
- For a style comparison, preserve the arrangement. When comparing [JS typography](../diagrams-js/style.md), remeasure each font and keep the same labels.
- For one preview, check the draft in step 3, then deliver it without a comparison.

## 3. Render and check each candidate

1. Use the chosen route, style and library settings for each design. Build in separate locations using the requested format and scale.
2. Inspect the actual result using [the route checks](reader-checks.md). Verify the facts and interactions relevant to the decision.
3. Follow the [JavaScript checks](../diagrams-js/checks.md) or [PlantUML checks](../diagrams-plantuml/checks.md) for the selected method.

## 4. Compare and recommend

1. Present the candidates together in the available display format. Label each by the difference the user is choosing.
2. For each, state what a reader can answer, what they lose, and any missing facts. Include dimensions, footprint and the quality score where applicable.
3. Recommend the best fit for the reader's decision and give the tradeoff that could change it.

## 5. Stop or finish as requested

- **Comparison only** — stop after the comparison and recommendation.
- **User chooses** — ask which option or combination to use. Wait before making the final version.
- **Agent chooses and finishes** — apply the recommendation without another approval step.
- **Final delivery** — populate the chosen design from verified inputs, recheck it and deliver the requested format, source and rebuild command. Save a reusable helper only when requested.
