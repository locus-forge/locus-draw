# Timeline tree in JavaScript

## When to use it

Which experiments contributed to the release, and which stopped early?
Give `layout.timelineTree` the dates, titles and parent IDs. It places each
milestone, connects parallel work, and draws a ring at each merge. The example
below follows two trials from a common baseline. Only Option A feeds the release.

For manual composition, see [branching timelines](layout.md#branching-timelines).

## Related types

Use a [timeline](type-timeline.md) for linear dated milestones without branching ancestry, a [Git graph](type-git-graph.md) for commit-only merge and cherry-pick provenance, or a [Gantt chart](type-gantt.md) when tasks have start-to-end durations. For timeless topic hierarchies, use a [roadmap tree](type-roadmap-tree.md) or [mind map](type-mind-map.md).

## Minimal source

```js
import { Scene, layout } from "@locus-forge/locus-draw";

const scene = new Scene();
layout.timelineTree(scene, {
  axis: { mode: "slice", showGaps: true },
  branches: [
    { id: "main", label: "Main", color: "#2563eb", style: "chain" },
    { id: "trials", label: "Trials", color: "#0f766e", style: "list" },
  ],
  nodes: [
    { id: "start", title: "Baseline", branch: "main", time: "2026-04-01", status: "done" },
    { id: "a", title: "Option A", branch: "trials", time: "2026-04-02", parents: ["start"], status: "accepted" },
    { id: "b", title: "Option B", branch: "trials", time: "2026-04-02", parents: ["start"], status: "killed" },
    { id: "ship", title: "Release", branch: "main", time: "2026-04-04", parents: ["start", "a"], status: "active" },
  ],
});
scene.write("timeline-tree.excalidraw");
```

## Limits

Give each node a unique ID across the scene, including other trees, and keep the
parent graph acyclic. Set `axis: { mode: "none" }` to show dependencies without
dates. In `"slice"` mode, column widths follow the text. A gap marker counts
skipped days. The width of a band does not measure time.

- A `chain` moves right. Use increasing `order` values within a date and the
  same value on separate branches to align parallel steps.
- A `list` stacks parallel rows by `order`. Continuing rows join a shared exit.
  The smallest row order positions the list within its date. Keep it at least
  as high as the order of any parent on that date.
- A `ladder` joins consecutive rows in sequence. Request `inline: true` on a
  list or ladder to use the parent lane when space permits.
- `laneMode: "compact"` reuses free lanes. Use `"branch"` for separate lanes.
  `branchStyle: "tree"` fans out on both sides. Use `"git"` for a top trunk.

Keep `label` short and put the full name in `title`. An optional `sublabel`
appears in monospace. Use `status` to mark a node as `accepted`, `done`, `active`,
`inconclusive`, `killed` or `planned`. A killed leaf gets a stop mark.
For details on click, call `scene.toHtml({ layout: "popover" })`.
The viewer shows `code` as a badge and uses `kind`, `branch`, `summary`,
`details`, `tags` and `links` from each node. Use HTTPS links or local anchors.
The [HTML export](authoring.md#export-self-contained-html) keeps all parents
of a merge visible and does not add tree folding.
