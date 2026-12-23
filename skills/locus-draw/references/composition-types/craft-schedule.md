# Schedule and Gantt craft

Use this guide to pick the right time/work view and build clear [Gantt](index.md#gantt) charts and [timelines](index.md#timeline) without scale distortion or drifting dates.

## Choose the schedule form and route

| Reader's question | Best diagram type & route |
| --- | --- |
| When tasks run on a calendar, how long they last, and how slips cascade | **[Gantt in PlantUML](../diagrams-plantuml/type-gantt.md)** (`@startgantt`) — preferred when `method` is unconfigured (`source: defaults`), `plantuml` is available, and no HTML/custom cards are needed; PlantUML computes date math, `closed` weekends/holidays, `today` lines, and dependency shifts automatically. |
| Presentation roadmap with dated callouts, custom icons, status chips, or interactive `t3-html` | **[Gantt](../diagrams-js/type-gantt.md) or [Timeline](index.md#timeline) in JavaScript** — full control over visual hierarchy, [callouts](../diagrams-js/callouts.md), and HTML inspector details from derived day/week offsets. |
| Simultaneous dated milestones or release markers without task duration bars | **[Timeline](index.md#timeline)** — clean calendar axis with stacked lanes for same-day events. |
| Critical path duration and remaining slack without calendar dates | **[Schedule network](index.md#schedule-network)** — directed activity graph with explicit durations and slack. |
| Hierarchical work breakdown without a time axis | **[Task or WBS tree](index.md#tree)** (`layout.wbsTree` / `layout.indentedTaskTree`). |

## Hard and structural rules

- **One coherent timeframe per chart:** never mix a 2-week sprint plan with a 2-year roadmap on the same horizontal axis (long spans crush short bars into unreadable slivers). Split multi-horizon plans into an executive roadmap and a sprint detail chart.
- **Anchor the start and chain dependencies:** give the project or root task an explicit anchor date (`Project starts YYYY-MM-DD` or `day 0`), then derive sequential task starts from predecessors (`[Review] starts at [Draft]'s end` in PlantUML, or `draft.start + draft.days` in JS) instead of hardcoding independent dates that drift on edits.
- **Define predecessors before referencing them:** declare every upstream task or milestone before downstream `starts at` rules, and represent milestones as **zero-duration** events (`happens` in `@startgantt` or a diamond marker in JS), never 1-day bars.

## Timeframes, sections, and labels

- **Section at `8+` tasks; split past `~25` tasks:** group horizontal rows with `-- Phase --`, `-- Team --`, or `-- Workstream --` headers once a chart reaches `8+` items. Beyond `~25` tasks, split by phase or workstream.
- **Critical-path and status restraint:** distinguish completed context (PlantUML `is 100% completed` or neutral muted JS fill), current active work, genuine critical-path bottlenecks (PlantUML `is colored in #FEF2F2/#D92027` or JS `color: "risk"` / `"removed"`), and zero-duration milestones (PlantUML `happens` or JS diamond markers). *If half the chart is marked critical, nothing is critical.*
- **Compact left-gutter labels:** keep task titles to **2–5 words** (`Verify billing migration`) and milestone names to **1–3 words** (`GA launch`, `Schema freeze`) so the label gutter does not crowd the calendar grid.

| Avoid | Prefer | Why |
| --- | --- | --- |
| 3-day bugfix bars on a `2026–2028` axis | Separate `Q2 Release Gantt` (weeks) from `3-Year Roadmap` (quarters) | Preserves readable bar widths and honest time proportions. |
| Hardcoding `[Review] starts 2026-05-06` after a 2-day `[Draft]` | `[Review] starts at [Draft]'s end` *(or `draft.start + draft.days`)* | Duration edits cascade automatically without manual date math. |
| Coloring 12 of 15 bars as critical (`is colored in #FEF2F2/#D92027` / `color: "risk"`) | Neutral/blue default bars; highlight only the single zero-slack chain | Lets the reader spot real schedule risk immediately. |
| 10-word task row `"Complete backend API implementation and run staging smoke tests"` | `Implement API` + `Run staging smoke tests` *(2–5 words each)* | Prevents a wide left gutter from squeezing the calendar axis. |

## Pre-build checklist

1. **Coherent scale:** all tasks fit comfortably on one unit scale (hours, days, weeks, or quarters) without sub-pixel bars.
2. **Anchor & dependency order:** an explicit start anchor exists, every sequential task derives its start from its predecessor, and no task references a later-declared ID.
3. **Zero-duration milestones:** gates, freezes, and launches use milestone markers (`happens` / diamond) with `1–3` word labels.
4. **Sectioning & budget:** charts with `8+` rows group tasks by phase, owner, or workstream, and total rows stay `≤ ~25`.
5. **Restrained emphasis:** critical-path or risk coloring highlights only true schedule-driving bottlenecks.
6. **Gutter readability:** every task name is `2–5` words and clears gridlines, dependency elbows, and date headers.
