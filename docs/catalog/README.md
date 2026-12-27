---
title: Diagram examples
type: index
status: active
updated: "2026-12-12T00:22:24Z"
source_commit: "6e8809319cca"
update_event: "sync"
context: "changes=XL files=371 task=T-26"
description: "Find paired sources, editable scenes, previews and commands by reader question."
---

# Diagram examples

Choose a question to compare editable Draw outputs. Each page links to its source, preview, technical guidance and rebuild commands.

[Common cases](#common-cases) · [Card presentations](profiles.md) · [Compatibility starters](starters.md) · [SVG reuse](svg-reuse.md) · [Documentation](../index.md)

## Systems and data

| Diagram | What to look for |
| --- | --- |
| [C4 Context](types/c4-context.md) · [C4 Container](types/c4-container.md) · [C4 Component](types/c4-component.md) | Who uses the system, what runs inside it, and which component calls outside its owner? C4 context, container and component views. |
| [Architecture delta](types/architecture-delta.md) | Which service and connection change when the indexer is replaced? Two snapshots with explicit stable keys and a change ledger. |
| [IT current-state](types/it-state.md) | Which team still owns a live legacy service, and what shared dependency would a migration affect? A live estate shared across two owners. |
| [Nested](types/nested.md) | Which team and system own each service, and where does a request leave that boundary? Two levels of containment. |
| [Layer stack](types/layers.md) | Which layer owns each component and which calls cross those layers? Three abstraction levels. |
| [High-Level](types/high-level.md) | How do orders move through a cluster from ingestion to a usable dataset? One data cluster and its boundary. |
| [Medallion](types/medallion.md) | What quality and access rule applies at each data tier? Bronze, silver and gold with named permissions. |
| [Data flow](types/data-flow.md) | Where does each payload go, and which transfer bypasses storage? Labeled payloads with storage and a bypass. |
| [DP integration](types/dp-integration.md) | How do two producers reach two consumers through the data platform? Two incoming and two outgoing feeds. |
| [DP security matrix](types/dp-security-matrix.md) | Which role may access each component and where is a rule missing? Allow, deny and missing policy entries. |
| [Deployment](types/deployment.md) | Which host runs each replica and which port connects them? Two zones, hosts and replicas connected by a named port. |
| [UML class](types/uml-class.md) | How do attributes, operations, ownership and inheritance differ? Class compartments, multiplicities and six relationship kinds. |
| [Database schema](types/db-schema.md) | Which columns form a composite key and which foreign key points to the account? Composite key, foreign key and index annotations. |

## Work and time

| Diagram | What to look for |
| --- | --- |
| [Flowchart](types/branching-process.md) | Which outcome sends a request back for another attempt? One decision and retry loop. |
| [Sequence](types/sequence.md) | Who calls whom and which response returns first? Calls and responses between named participants. |
| [State machine](types/state-machine.md) | Which event and guard allow a transition? One guarded state machine. |
| [Steps](types/steps.md) | How does a new editor publish a verified change? Three numbered actions with icons. |
| [Timeline](types/timeline.md) | Which releases share a date, and how long separates the next event? Calendar milestones, including simultaneous events. |
| [Swimlane](types/swimlane.md) | Who owns the next step after each decision? Owner columns with a cross-lane branch. |
| [Loop](types/loop.md) | How does feedback from each release change the next hypothesis? One closed cycle and an evidence store. |
| [Gantt](types/gantt.md) | When does Review follow Draft, and on which date is Publish scheduled? Dated tasks, a dependency and a milestone. |
| [Linear](types/linear-process.md) · [Staged](types/staged-process.md) | Who handles an item at each stage and what do they hand over? Linear or staged handoff with a named payload. |
| [Kanban](types/kanban.md) | Which work is blocked or at the work-in-progress limit? Dated snapshot with WIP limits and a blocker. |
| [User journey](types/journey.md) | At which stage does a customer need reassurance? Actions and qualitative sentiment by stage. |
| [Service blueprint](types/service-blueprint.md) | What does a customer see during booking and which hidden work supplies the result? One visible-to-hidden boundary and handoff. |
| [Story map](types/story-map.md) | Which stories complete the first release of a booking journey? Activities with a first-release cut. |
| [Event modeling](types/event-modeling.md) | How does a user command become a stored event and a read model? One command, event and read model. |

## Relationships and dependencies

| Diagram | What to look for |
| --- | --- |
| [ER / data model](types/entity-relationship.md) | What identifies an entity and how many related records may it have? Primary and foreign keys with optional one-to-many cardinality. |
| [Git graph](types/git-graph.md) | Which commits are the parents of a merge and which patch was copied? Merge parents and distinct cherry-pick provenance. |
| [Roadmap tree](types/roadmap-tree.md) | Which skills or tasks belong to each branch of a central topic? Two-sided topic tree with branches extending left and right. |
| [Mind map](types/mind-map.md) | Which subtopics belong to each part of one topic, read left to right (default) or top to bottom (`direction: "vertical"`)? Pills with one branch port per parent, ready to fold in HTML. |
| [Tree](types/task-tree.md) | What belongs under each parent, and which leaf is an independent prerequisite? Task hierarchy with one independent prerequisite. |
| [File tree](types/file-tree.md) | How is a repository or directory hierarchy organized on disk, and what is the role of each key path? Indented folder tree with bound callout cards. |
| [Org chart](types/org-chart.md) | Who manages the support teams, and where should an incident be escalated? Direct reports and a separate escalation link. |
| [Fishbone](types/fishbone.md) | Which groups of causes could explain slow check-in? Two cause groups for one observed effect. |
| [Dependency graph](types/dependency.md) | Which libraries share a dependency and where is the build cycle? Directed graph with fan-in and a cycle. |
| [SBGN](types/sbgn.md) | Which pool is consumed, what is produced, and which factor modulates this step? Process-description fragment with three arc roles. |
| [Requirement traceability](types/requirement-traceability.md) | Which requirements have implementation and verification evidence? One verified requirement and one coverage gap. |
| [Schedule network](types/schedule-network.md) | Which dependency path sets the finish time and how much slack remains? Two paths with stated durations and slack. |

## Measurements and comparisons

| Diagram | What to look for |
| --- | --- |
| [Quadrant](types/quadrant.md) | Which changes combine low effort with high impact? Two numerical thresholds and a boundary case. |
| [Radar / Spider](types/radar.md) | How do two profiles compare on five equally scaled dimensions? Two series across five axes with a shared scale. |
| [Polar chart](types/polar.md) | How does one measure vary around a cycle? One series around four cyclic categories. |
| [Ranked pyramid](types/pyramid.md) | Does tier width stand for rank or a measured drop in volume? PlantUML ranks tiers; JavaScript also computes the quantitative funnel. |
| [Bar chart](types/bar.md) | How do resolved tickets compare across queues on a common count scale? Nonnegative counts on a zero baseline. |
| [Waterfall](types/waterfall.md) | Which signed changes explain the difference between two totals? A start total, signed contributions and the end total. |
| [Treemap](types/treemap.md) | What share of the total does each component occupy? Flat shares with short labels. |
| [Heatmap](types/heatmap.md) | Which row and column combinations have high, low, zero or missing values? Rectangular numeric data with explicit missing values. |
| [Line chart](types/line.md) | How did two queues change over unequal day intervals, including a missing reading? Uneven time intervals and a visible gap. |
| [Scatter plot](types/scatter.md) | How does elapsed time vary with batch size? Two numeric axes with a marked coincident observation. |
| [Sankey](types/sankey.md) | How much flow leaves each branch and recombines at the next one? Conserved flow through one split and merge. |
| [Wardley map](types/wardley.md) | Where is each dependency on the value chain, and which capability is evolving? Four evolution stages and one planned move. |
| [Unit Grid](types/unit-grid.md) | How much of one hundred audited tickets met their response target? One hundred equally sized units. |

## Objects and spatial regions

| Diagram | What to look for |
| --- | --- |
| [Exploded axonometric](types/exploded.md) | In what order do the separated parts fit together? Rectangular parts along a common vertical axis. |
| [Axonometric plan](types/axonometric-plan.md) | Which zone contains an object on an oblique floor plan? Adjacent rectangular zones and a placed object. |
| [Venn](types/venn.md) | Which items belong to one set, the other set, or both? Two sets with qualitative overlap. |

## Common cases

- [Place a compact fork](common-cases/compact-research.md) — Use two wide research cards around a central guide. Their centers are 360 units apart, leaving a 40-unit gap for two 320-unit cards.
- [Open-leaf tree](common-cases/compact-tree-open-leaf.md) — Follow the billing release plan from the root to the leaves. The borderless leaves keep each task on one line.
- [Recognize a crossing](common-cases/crossing.md) — Follow the copy above the reviewer. The short route crosses the incoming review request once.
- [Trace a job and its receipt](common-cases/delivery-receipt.md) — Follow a job down to the gateway, then trace its receipt through the dispatcher to the ledger.
- [Route below the reviewer](common-cases/detour.md) — Move both interior waypoints below the reviewer. The copy takes a longer route but clears the request.
- [Let Draw choose ports](common-cases/fork-auto.md) — Trace the split from the research question. Automatic attachment shortens the path but puts both ends near corners on the team card.
- [Choose the fork ports](common-cases/fork-ports.md) — Assign top and bottom midpoints on the two research cards. Check that both branches now read downwards.
- [Horizontal tree with notes](common-cases/horizontal-tree.md) — Read the hierarchy from left to right. The side notes align with their subjects without widening every card.
- [Indented task checklist](common-cases/indented-task-tree.md) — Trace task status through indentation, vector glyphs and parent rollups in a narrow column.
- [Merge three inputs](common-cases/merge-horizontal.md) — Keep the middle path straight. Arrange the other inputs on the same side in the order of their producers.
- [Three routes between the same ports](common-cases/offset-routing.md) — Compare a direct diagonal, the default shallow curve and a rounded orthogonal path. Only the path option changes.
- [Reserve a return lane](common-cases/returns.md) — Read the forward handoffs down the right column. The outside path sends changes back to the author and the inside path returns to clarification.
- [Bind two offset cards](common-cases/review-build.md) — Move Review or Build in the editor. The arrow should follow both frames and leave each port with a straight lead.
- [Slim annotated cards](common-cases/slim-annotated-tree.md) — Use an icon and a second line only where the metadata adds information beyond the title.
- [Work breakdown with a prerequisite](common-cases/wbs-task-tree.md) — Read the hanging leaves by branch, then follow the cross-branch prerequisite separately from the hierarchy.
- [A numbered walkthrough](common-cases/windowed-badges.md) — Match the numbered rows on the left to notes on the right. Path labels distinguish similar names without crossing arrows.

For offline filtering, download the checkout and open [the HTML catalog](index.html). The [JSON index](catalog.json) lists the same outputs.
