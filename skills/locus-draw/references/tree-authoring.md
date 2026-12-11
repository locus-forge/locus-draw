# Compact trees and single-line node labels

Most trees break visually when every node is rendered as a tall card carrying a
title, a large icon, and a bullet description that repeats the title. Default to
**compact single-line nodes** and add boxes, inline icons, or secondary notes
only when they carry genuinely new information.

Use these recipes only for a real hierarchy. Independent parallel series need no artificial
root; compose them directly with rows, columns and sections. Requested orientation, grouping and
visible content take precedence over compact defaults and the example counts below.
When tree data changes across iterations (roadmaps, portfolios, checklists), store
the tree facts in JSON (`<name>.data.json` or `locus-draw tree-spec`) and keep
the rendering script thin; see [separate data, rendering, and HTML chrome](javascript-authoring.md#separate-data-rendering-and-html-chrome).

## Choose the tree archetype

| Reader's situation | Recommended API & style | Why it wins |
| --- | --- | --- |
| General branching hierarchy (3+ levels, up to ~25 nodes) | `layout.horizontalTree(scene, spec, { nodeStyle: "open-leaf" })` *(default when `iconId` is omitted)* | Lowest visual noise and smallest footprint (~80% less area than cards); color-coded branch pills with borderless single-line leaves. |
| Same horizontal tree, but leaves must be framed boxes or binding targets | `layout.horizontalTree(scene, spec, { nodeStyle: "open-leaf", leafStyle: "pill" })` or `nodeStyle: "pill"` | Keeps slim ~38–42 px single-line rows while framing every leaf cleanly. |
| 2-level groups with flat leaf lists (workstreams, experiments, deliverables) or cross-branch prerequisites | `layout.wbsTree(scene, spec)` | Keeps top-down WBS reading order at normal width (~960 px) via horizontal depth-1 groups and hanging vertical leaf spines; routes `secondaryEdges` cleanly below columns. For narrow fixed output, many columns may need another layout; a requested wide canvas can retain them. |
| Narrow columns (≤ 720 px), status/progress checklists, or 15–40+ tasks | `layout.indentedTaskTree(scene, spec)` | Native-scale single-column outliner with rounded branch elbows, native vector status glyphs, branch rollups (`2/3`), and right-aligned status chips. |
| Nodes genuinely carry distinct secondary facts (metric, SLA, owner, threshold) | `layout.horizontalTree(scene, spec, { nodeStyle: "slim-card" })` | Top-left compact icon (26–30 px) spanning title + 1-line `note`; cuts canvas area by ~66% compared to legacy stacked `iconPanel` cards. |

### Optional inline SVG icons

Icons are **off by default** in compact single-line trees (`icons: "none"`).
When icons clarify domain categories, enable `icons: "branches"` (root and
branch pills only, `20–24 px`) or `icons: "all"`. Avoid shrinking complex
512 px bundled illustrations below `24 px` on dense leaf rows—use simple
silhouettes, `slim-card` (`26–30 px`), or native `status` dots/glyphs instead.

## Write clear single-line node titles

Vague instructions like *"write a short title"* cause models to drift into
bureaucratic nouns, raw code IDs, or redundant descriptions. Follow this
guidance for compact tree labels when wording is open. Preserve requested full titles, IDs
and distinct metadata; use a richer card when needed rather than deleting them:

1. **One scannable line (2–5 plain words, target ≤ 30 chars).** Never add a
   description or bullet that restates the title in slightly different words.
2. **Match the grammar to the tree type—and keep siblings parallel:**
   - **Tasks, steps, or triggered work:** `Verb + concrete object`
     (*"Retry failed webhooks"*, *"Verify ledger totals"*).
   - **Components, concepts, or taxonomies:** `Concrete noun phrase`
     (*"Billing ledger"*, *"Canary gate"*).
3. **Never repeat the parent's words in its children.** Under *"Migrate payment
   data"*, write *"Verify ledger totals"*, not *"Verify payment migration ledger
   totals"*.
4. **Normalize noisy source task titles.** When importing from trackers
   (`"[BILL-412] Investigate and fix issue where..."`), rewrite to the plain
   human action or outcome while keeping the concrete domain object. Preserve
   verbatim IDs or exact service names only when the user asks for them.
5. **Avoid filler words and raw identifiers.** Skip generic wrappers (*Handle*,
   *Manage*, *Process*, *Ensure*, *Support*, *Misc*, *Overview*, *Logic*,
   *Module*) and avoid raw `snake_case` or file paths unless the diagram is a
   file tree.

| Avoid | Prefer | Why |
| --- | --- | --- |
| `Implementation of webhook retry logic` | `Retry failed webhooks` | Direct `Verb + object`, drops filler nouns. |
| `Migration: backfill historical invoices` *(under Migrate payment data)* | `Backfill invoice records` | Removes words already carried by the parent branch. |
| `Handle checkout errors` | `Guard duplicate charges` | Names the concrete risk instead of a vague verb. |
| `BILL-412 fix_tax_reconcile` | `Reconcile tax rates` | Plain language readable in one second. |
| Title + bullet `"- Reconcile tax rate calculations"` | Single line `Reconcile tax rates` *(or add distinct `note: "EU VAT + US state rules"`)* | Zero repetition between title and note. |

## Packaged examples

All four examples render the same 13-task hierarchy directly from the public JS
API with zero `TEXT_WIDTH_OVERFLOW` warnings.

### 1. Open-leaf horizontal tree (default)

![Compact open-leaf horizontal tree](../assets/common-cases/compact-tree-open-leaf.png)

[Source](../assets/common-cases/compact-tree-open-leaf.mjs) · [Editable scene](../assets/common-cases/compact-tree-open-leaf.excalidraw) · [PNG](../assets/common-cases/compact-tree-open-leaf.png)

### 2. Top-down WBS hybrid with cross-branch prerequisite

![Top-down WBS task tree](../assets/common-cases/wbs-task-tree.png)

[Source](../assets/common-cases/wbs-task-tree.mjs) · [Editable scene](../assets/common-cases/wbs-task-tree.excalidraw) · [PNG](../assets/common-cases/wbs-task-tree.png)

### 3. Narrow indented task checklist

![Compact indented task tree](../assets/common-cases/indented-task-tree.png)

[Source](../assets/common-cases/indented-task-tree.mjs) · [Editable scene](../assets/common-cases/indented-task-tree.excalidraw) · [PNG](../assets/common-cases/indented-task-tree.png)

### 4. Slim annotated cards (when nodes carry distinct metadata)

![Slim annotated tree cards](../assets/common-cases/slim-annotated-tree.png)

[Source](../assets/common-cases/slim-annotated-tree.mjs) · [Editable scene](../assets/common-cases/slim-annotated-tree.excalidraw) · [PNG](../assets/common-cases/slim-annotated-tree.png)
