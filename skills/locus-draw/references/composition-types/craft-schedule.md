# Schedule and Gantt craft

Use this guide to pick the right time/work view and build clear [Gantt](index.md#gantt) charts and [timelines](index.md#timeline) without scale distortion or drifting dates.

## Choose the schedule form

| Reader's question | Diagram and layout |
| --- | --- |
| When tasks run on a calendar, how long they last, and how slips cascade | [Gantt chart](../diagrams-js/type-gantt.md) with bars on one time scale. Derive dates from dependencies and apply working-day rules in the source. |
| Presentation roadmap with dated callouts, custom icons, status chips, or interactive `t3-html` | **[Gantt](../diagrams-js/type-gantt.md) or [Timeline](index.md#timeline) in JavaScript** — full control over visual hierarchy, [callouts](../diagrams-js/callouts.md), and HTML inspector details from derived day/week offsets. |
| Simultaneous dated milestones or release markers without task duration bars | **[Timeline](index.md#timeline)** — clean calendar axis with stacked lanes for same-day events. |
| Critical path duration and remaining slack without calendar dates | **[Schedule network](index.md#schedule-network)** — directed activity graph with explicit durations and slack. |
| Hierarchical work breakdown without a time axis | **[Task or WBS tree](index.md#tree)** (`layout.wbsTree` / `layout.indentedTaskTree`). |

## Hard and structural rules

- **One coherent timeframe per chart:** never mix a 2-week sprint plan with a 2-year roadmap on the same horizontal axis (long spans crush short bars into unreadable slivers). Split multi-horizon plans into an executive roadmap and a sprint detail chart.
- **Anchor the start.** Set a date for the project or choose day zero. Derive each dependent start from the predecessor’s finish, such as `draft.start + draft.days` when all days count.
- **Define predecessors before referencing them.** Use a diamond at the exact date of each milestone. A milestone has zero duration.

## Timeframes, sections, and labels

- **Section at `8+` tasks; split past `~25` tasks:** group horizontal rows with phase, team or workstream headers once a chart reaches `8+` items. Beyond `~25` tasks, split by phase or workstream.
- **Show critical work sparingly.** Use muted fills for completed work and reserve a distinct color for genuine bottlenecks. Label status explicitly so readers can tell it apart from schedule risk.
- **Compact left-gutter labels:** keep task titles to **2–5 words** (`Verify billing migration`) and milestone names to **1–3 words** (`GA launch`, `Schema freeze`) so the label gutter does not crowd the calendar grid.

| Avoid | Prefer | Why |
| --- | --- | --- |
| 3-day bugfix bars on a `2026–2028` axis | Separate `Q2 Release Gantt` (weeks) from `3-Year Roadmap` (quarters) | Preserves readable bar widths and honest time proportions. |
| Hardcoding a start date for Review | Derive the offset with `draft.start + draft.days` | Changes to the draft duration move the review date automatically. |
| Coloring 12 of 15 bars as critical | Neutral bars with emphasis on zero-slack tasks | Lets the reader spot real schedule risk immediately. |
| 10-word task row `"Complete backend API implementation and run staging smoke tests"` | `Implement API` + `Run staging smoke tests` *(2–5 words each)* | Prevents a wide left gutter from squeezing the calendar axis. |

## Pre-build checklist

1. **Coherent scale:** all tasks fit comfortably on one unit scale (hours, days, weeks, or quarters) without sub-pixel bars.
2. **Anchor & dependency order:** an explicit start anchor exists, every sequential task derives its start from its predecessor, and no task references a later-declared ID.
3. **Zero-duration milestones:** gates, freezes, and launches use diamonds with `1–3` word labels.
4. **Sectioning & budget:** charts with `8+` rows group tasks by phase, owner, or workstream, and total rows stay `≤ ~25`.
5. **Restrained emphasis:** critical-path or risk coloring highlights only true schedule-driving bottlenecks.
6. **Gutter readability:** every task name is `2–5` words and clears gridlines, dependency elbows, and date headers.
