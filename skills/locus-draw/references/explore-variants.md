# Explore diagram variants (brainstorm mode)

Use this workflow when the user wants to compare visual approaches before
committing to one layout—for example: *"draw a few variants of this diagram so
we can pick the best one"* or *"brainstorm how to visualize these tasks"*.

## 1. Freeze one shared semantic dataset

Extract the facts once before drawing any candidate:

- Keep **identical** node IDs, labels, hierarchy/relationships, and optional
  statuses across all variants so the user compares **visual form**, not drift
  in wording.
- Apply the [single-line label rules](tree-authoring.md#write-clear-single-line-node-titles)
  up front so no variant carries redundant descriptions.

## 2. Pick 3–5 structurally distinct candidates

Vary the **layout archetype or visual weight**, not just colors:

- **For hierarchies and task trees** (see [compact trees](tree-authoring.md)):
  1. `open-leaf` horizontal tree (`layout.horizontalTree`, borderless leaves — default baseline candidate)
  2. `wbs-tree` top-down hybrid (`layout.wbsTree`, horizontal groups + stacked leaf spines; shines for 2-level groups and cross-branch prerequisites)
  3. `indented-task-tree` (`layout.indentedTaskTree`, narrow single-column outliner with progress rollups and status chips)
  4. Optional 4th candidate when relevant: `pill` (framed leaves), `icons: "branches"`, or `slim-card` (when nodes carry genuinely distinct non-redundant `note` metadata).
- **For flows, architectures, or comparisons:** pick 3–4 genuinely distinct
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

### Automated quality checks and self-repair

| Code | What it catches | Bounded auto-repair (1–2 passes) |
| --- | --- | --- |
| `TEXT_WIDTH_OVERFLOW` *(in `diagnostics.json`)* | Text wraps or overflows its allocated box | Measure with `measureText(..., { metrics: "handwritten" })` or widen pill padding. |
| `AREA_PER_NODE` | Bloated cards (`> 75k px²/node` compact, `> 110k` annotated) | Switch from `card` → `slim-card` → `pill` → `open-leaf`, or tighten gaps. |
| `EFFECTIVE_READABILITY_FLOOR` | Wide canvas shrinks primary text below `11.5 px` (fail `< 9.5 px`) at `728 px` display width | Narrow canvas (switch wide top-down trees to `open-leaf` or `indentedTaskTree`) or raise node font size. |
| `ASPECT_RATIO_EXTREME` | Canvas wider than `2.8:1` or overly tall/skinny | Move > 4 horizontal WBS columns into `open-leaf` or `indentedTaskTree`. |
| `DESCRIPTION_REPEATS_TITLE` | Card description/bullet repeats its own title (`containment ≥ 0.50`) | Strip redundant bullets and switch to single-line nodes, or replace with distinct metadata (owner, metric, SLA). |
| `MICRO_ICON_LEGIBILITY` | Complex SVG illustration rendered `< 24 px` | Drop decorative leaf icons (`icons: "none"`), keep detailed SVGs `≥ 26 px` (`slim-card`), or use native status dots/glyphs. |
| `LABEL_WORD_BUDGET` | Node labels exceed 2–5 concise words | Compress labels using the [5-rule title contract](tree-authoring.md#write-clear-single-line-node-titles). |

Always open the exported PNGs visually after automated checks pass to confirm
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
