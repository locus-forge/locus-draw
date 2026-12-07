# Explore diagram variants (brainstorm mode)

Use this workflow when the user wants to compare visual approaches before
committing to one layout—for example: *"draw a few variants of this diagram so
we can pick the best one"* or *"brainstorm how to visualize these tasks"*.

## 1. Freeze one shared semantic dataset

Extract the facts once before drawing any candidate:

- Keep **identical** node IDs, labels, hierarchy/relationships, and optional
  statuses across all variants so the user compares **visual form**, not drift
  in wording.
- Apply [compact label guidance](tree-authoring.md#write-clear-single-line-node-titles)
  where wording/card form is open; retain requested full titles, IDs and substantive conclusions.

## 2. Pick useful distinct candidates

Honor the requested count; otherwise compare only useful alternatives (often 2–3).
Vary open choices in **layout archetype or visual weight**, keeping explicit axes, grouping,
continuity and visible content fixed:

- **For hierarchies and task trees** (see [compact trees](tree-authoring.md)):
  1. `open-leaf` horizontal tree (`layout.horizontalTree`, borderless leaves — default baseline candidate)
  2. `wbs-tree` top-down hybrid (`layout.wbsTree`, horizontal groups + stacked leaf spines; shines for 2-level groups and cross-branch prerequisites)
  3. `indented-task-tree` (`layout.indentedTaskTree`, narrow single-column outliner with progress rollups and status chips)
  4. Optional 4th candidate when relevant: `pill` (framed leaves), `icons: "branches"`, or `slim-card` (when nodes carry genuinely distinct non-redundant `note` metadata).
- **For flows, architectures, or comparisons:** pick useful distinct
  views from the [diagram type catalog](diagram-types.md) (for example:
  vertical owner columns vs horizontal staged bands vs compact flow).

## 3. Render in parallel and run automated quality gates

Export each candidate into its own local working folder (e.g.
`.local/<topic>-variants/<variant>/`) and inspect both `diagnostics.json` and
`inspectSceneQuality(scene)` from `@locus-forge/locus-draw`:

```js
import { inspectSceneQuality } from "@locus-forge/locus-draw";

const report = inspectSceneQuality(scene, { targetDisplayWidth: 728 });
if (!report.ok) {
  console.warn(report.score, report.findings);
}
```

The `728` width above is a compact-image example, not a canvas limit. Set `targetDisplayWidth`
to the actual fixed delivery width. For a pannable canvas, inspect at reading zoom; whole-canvas
aspect/readability scores are advisory and must not rotate, fold or paginate the requested layout.
Report which findings apply and retain collision, binding and text-fit checks.

### Automated quality checks and self-repair

| Code | What it catches | Bounded auto-repair (1–2 passes) |
| --- | --- | --- |
| `TEXT_WIDTH_OVERFLOW` *(in `diagnostics.json`)* | Text wraps or overflows its allocated box | Measure with `measureText(..., { metrics: "handwritten" })` or widen pill padding. |
| `AREA_PER_NODE` | Bloated cards (`> 75k px²/node` compact, `> 110k` annotated) | Use `annotatedCards: true` for annotated cards. Simplify card form or tighten gaps only when that choice is open; retain requested frames and content. |
| `EFFECTIVE_READABILITY_FLOOR` | Wide canvas shrinks primary text below `11.5 px` (fail `< 9.5 px`) at `targetDisplayWidth` (default `728 px`) | For fixed-width output, adjust spacing/type or choose another layout only if it preserves the request. For panning, verify text at reading zoom. |
| `ASPECT_RATIO_EXTREME` | Canvas wider than `2.8:1` or overly tall/skinny | Check the delivery contract; retain requested wide/tall grouping on a pannable canvas. Change the layout only when that choice is open. |
| `DESCRIPTION_REPEATS_TITLE` | Card description/bullet repeats its own title (`containment ≥ 0.50`) | Strip redundant bullets and switch to single-line nodes, or replace with distinct metadata (owner, metric, SLA). |
| `MICRO_ICON_LEGIBILITY` | Complex SVG illustration rendered `< 24 px` | Drop decorative leaf icons (`icons: "none"`), keep detailed SVGs `≥ 26 px` (`slim-card`), or use native status dots/glyphs. |
| `LABEL_WORD_BUDGET` | Node labels exceed 2–5 concise words | Shorten only open wording using [compact label guidance](tree-authoring.md#write-clear-single-line-node-titles); retain required full titles, IDs and conclusions, recording an inapplicable heuristic. |

Always open the exported PNGs visually after applicable automated checks pass to confirm
alignment, curve smoothness, and hierarchy clarity.

## 4. Present a side-by-side comparison

Show the user all rendered candidates together (using an inline HTML comparison
gallery when the host supports it, or linked PNGs with a compact comparison
table):

- **Dimensions (`W × H px`) and footprint** relative to each other.
- **Quality score and tradeoffs** (1 line per variant: e.g., *"fastest scan"*,
  *"shows cross-branch dependency"*, *"scales to 30+ tasks in narrow docs"*).
- **Clear recommendation** stating which variant should be the default and why.

## 5. Promote the chosen winner

Once the user selects a variant—or asks to combine options (such as `open-leaf`
with `leafStyle: "pill"` or `icons: "branches"`)—write the final `.mjs` source,
`.excalidraw` scene, and `.png` to the requested destination path (or save the
helper into the project's Draw library).
