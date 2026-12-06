---
name: prioritized-gantt-draw
description: "Compose editable Prioritized Gantt roadmaps (P0/P1/P2 swimlanes, proportional progress bars, decision milestones, dependencies, and split-right interactive HTML) using the prioritized-gantt Locus Draw Library."
---

# Prioritized Gantt (Companion Skill for Locus Draw)

Use this skill together with `locus-draw`. This library supplies priority swimlane
headers, proportional progress task bars, decision milestones (`◆`), dependency
connectors, and `split-right` HTML details wiring; `locus-draw` remains responsible
for routing, export, and visual verification.

## Components and tokens

Run `npx --no-install locus-draw library show prioritized-gantt --json` to inspect
resolved module paths and component metadata:

- Import tokens from `themes/gantt.mjs`: `GANTT_THEME`
- Import components from `components/gantt.mjs`:
  - `prioritizedGantt(scene, spec, options)` — full roadmap builder returning `{ block, lanes, tasks, milestones, dependencies, details, renderHtml, toHtml }`.
  - `ganttSwimlane(scene, x, y, options)` — collapsible priority lane header (`node:<id>`) + body band (`area:<id>-body`, `parentId: id`).
  - `ganttTaskBar(scene, x, y, options)` — proportional progress bar (`done`/`total` e.g. `4/5`, `2/5`, `0/3`) with `.withBindingTarget(frame)`.
  - `ganttMilestone(scene, cx, cy, options)` — decision gate diamond (`◆`) with measured caption and `.withBindingTarget(diamond)`.
  - `ganttDependency(scene, source, target, options)` — native-bound orthogonal connector (`blocking`, `handoff`, `advisory`).

## Visual and interactive conventions

1. Group work into priority/parallelism swimlanes ordered top-to-bottom: `P0` (critical path), `P1` (core platform), `P2` (polish/tooling).
2. Keep every task bar and milestone inside its lane with `parentId` set to the lane `id` so double-clicking a lane header or clicking **Collapse branch** folds the lane cleanly and triggers vertical reflow in the HTML viewer.
3. Express completion proportionally with `done` and `total` (e.g. `4/5`, `2/5`, `0/3`) rather than bare text statuses; reserve `status: "risk"` or `"blocked"` for items needing attention.
4. Use `ganttMilestone` (`◆`) for decision gates and release cutoffs; connect predecessors with `ganttDependency` (`blocking` for hard gates, `handoff` for sequential work, `advisory` for soft links).
5. Export interactive roadmaps with `toHtml({ target: "standalone", layout: "split-right", initialSelection })` (or `target: "t3"` for inline thread previews) and validate native bindings with `assertNativeBindings(scene.elements)`.
