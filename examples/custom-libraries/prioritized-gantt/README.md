# Prioritized Gantt Locus Draw Library Example

This self-contained example implements the canonical **Locus Draw Library** (`schemaVersion: 1`)
contract using pure Scene primitives and zero runtime plugin framework:

- `library.json` — static manifest parsed by `locus-draw library list` and `locus-draw library show` without executing JavaScript.
- `SKILL.md` — thin companion domain rules for coding agents.
- `themes/gantt.mjs` — frozen `GANTT_THEME` palette, priority/status tones, and spacing tokens.
- `components/gantt.mjs` — `ganttTaskBar`, `ganttMilestone`, `ganttDependency`, `ganttSwimlane`, and the declarative `prioritizedGantt` builder returning editable scenes plus `split-right` HTML details.
- `examples/platform-release-gantt.mjs` — runnable end-to-end roadmap script producing both an editable `.excalidraw` scene and an interactive `split-right` HTML viewer with collapsible `P0`/`P1`/`P2` swimlanes.

## Features

- **Collapsible priority swimlanes (`P0`, `P1`, `P2`)** wired with `parentId` hierarchy so collapsing a lane folds its body, tasks, milestones, and attached dependencies while reflowing lower lanes and timeline gridlines upward with zero empty gaps.
- **Proportional task progress fills** (`4/5`, `2/5`, `0/3`) rendered with tinted fills, boundary dividers, and high-contrast bottom progress meters readable in Excalidraw, light mode, and dark mode.
- **Decision milestones (`◆`) and native-bound dependency arrows** (`blocking`, `handoff`, `advisory`) validated by `assertNativeBindings(scene.elements)`.
- **Interactive `split-right` details panel** populated with breadcrumbs, kind/status badges, CommonMark notes, and source citations.

## Run the Platform Release Roadmap example

From the repository root after `npm run build`:

```bash
# Write editable Excalidraw scene + interactive split-right HTML:
node examples/custom-libraries/prioritized-gantt/examples/platform-release-gantt.mjs examples/out/platform-release-gantt

# Or write a single .html or .excalidraw file:
node examples/custom-libraries/prioritized-gantt/examples/platform-release-gantt.mjs examples/out/platform-release-gantt.html
node examples/custom-libraries/prioritized-gantt/examples/platform-release-gantt.mjs examples/out/platform-release-gantt.excalidraw
```

## Wire into a project profile

Copy `locus.draw.example.json` to `.locus/locus.draw.json` (adjusting the relative
library path for your repository), then inspect statically:

```bash
npx --no-install locus-draw library list
npx --no-install locus-draw library show prioritized-gantt --json
```
