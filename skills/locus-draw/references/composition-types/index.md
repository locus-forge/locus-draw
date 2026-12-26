# Diagram types

1. Look up the requested notation here. If the purpose is open, [choose the explanation](../explanations/index.md) first.
2. Once the authoring method is known, check **Limits** on its page. A dash means no dedicated page for that route.

For a combination of views, see [view conventions](view-conventions.md).
For an open layout choice, [compare variants](compare-variants.md) on the same facts.
For route-independent modeling rules, complexity caps, and pre-build checklists on high-traffic families, open [architecture craft](craft-architecture.md), [flowchart and workflow craft](craft-flowchart.md), [data model craft](craft-data-model.md), [state machine craft](craft-state-machine.md), or [schedule craft](craft-schedule.md).

## Systems and data

- For a structural software [architecture overview](#architecture) with no requested alternative, prefer the shallowest [C4 view](view-conventions.md#c4-composition-and-ownership) that shows the required responsibilities and boundaries.
  - **Context** — one system, its users and neighboring systems.
  - **Container** — running applications and stores within one system.
  - **Component** — responsibilities inside one container and calls across its boundary.
- For [how a system works](../explanations/reader-questions.md#architecture-and-change), also trace a change through the governing rule. Preserve an explicit C4 level. Add a separate behavioral view if allowed, or agree on any change of scope first.
- Use [sequence](#sequence) for call order, [deployment](#deployment) for host placement or [data flow](#data-flow) for payloads.
- For [schemas](#db-schema), [classes](#uml-class), [changes](#architecture-delta), [layers](#layers) or [access rules](#dp-security-matrix), use the matching row. A color palette alone does not determine the view.

| Category | Reader’s question | PlantUML | JavaScript |
| --- | --- | --- | --- |
| <a id="architecture"></a>Architecture | Who uses the system, what runs inside it, and which component calls outside its owner? C4 context, container and component views. | [Context](../diagrams-plantuml/type-c4-context.md) · [Container](../diagrams-plantuml/type-c4-container.md) · [Component](../diagrams-plantuml/type-c4-component.md) | [Context](../diagrams-js/type-c4-context.md) · [Container](../diagrams-js/type-c4-container.md) · [Component](../diagrams-js/type-c4-component.md) |
| <a id="architecture-delta"></a>Architecture delta | Which service and connection change when the indexer is replaced? Two snapshots with explicit stable keys and a change ledger. | [PlantUML](../diagrams-plantuml/type-architecture-delta.md) | [JavaScript](../diagrams-js/type-architecture-delta.md) |
| <a id="it-state"></a>IT current-state | Which team still owns a live legacy service, and what shared dependency would a migration affect? A live estate shared across two owners. | [PlantUML](../diagrams-plantuml/type-it-state.md) | [JavaScript](../diagrams-js/type-it-state.md) |
| <a id="nested"></a>Nested | Which team and system own each service, and where does a request leave that boundary? Two levels of containment. | [PlantUML](../diagrams-plantuml/type-nested.md) | [JavaScript](../diagrams-js/type-nested.md) |
| <a id="layers"></a>Layer stack | Which layer owns each component and which calls cross those layers? Three abstraction levels. | [PlantUML](../diagrams-plantuml/type-layers.md) | [JavaScript](../diagrams-js/type-layers.md) |
| <a id="high-level"></a>High-Level | How do orders move through a cluster from ingestion to a usable dataset? One data cluster and its boundary. | [PlantUML](../diagrams-plantuml/type-high-level.md) | [JavaScript](../diagrams-js/type-high-level.md) |
| <a id="medallion"></a>Medallion | What quality and access rule applies at each data tier? Bronze, silver and gold with named permissions. | [PlantUML](../diagrams-plantuml/type-medallion.md) | [JavaScript](../diagrams-js/type-medallion.md) |
| <a id="data-flow"></a>Data flow | Where does each payload go, and which transfer bypasses storage? Labeled payloads with storage and a bypass. | [PlantUML](../diagrams-plantuml/type-data-flow.md) | [JavaScript](../diagrams-js/type-data-flow.md) |
| <a id="dp-integration"></a>DP integration | How do two producers reach two consumers through the data platform? Two incoming and two outgoing feeds. | [PlantUML](../diagrams-plantuml/type-dp-integration.md) | [JavaScript](../diagrams-js/type-dp-integration.md) |
| <a id="dp-security-matrix"></a>DP security matrix | Which role may access each component and where is a rule missing? Allow, deny and missing policy entries. | [PlantUML](../diagrams-plantuml/type-dp-security-matrix.md) | [JavaScript](../diagrams-js/type-dp-security-matrix.md) |
| <a id="deployment"></a>Deployment | Which host runs each replica and which port connects them? Two zones, hosts and replicas connected by a named port. | [PlantUML](../diagrams-plantuml/type-deployment.md) | [JavaScript](../diagrams-js/type-deployment.md) |
| <a id="uml-class"></a>UML class | How do attributes, operations, ownership and inheritance differ? Class compartments, multiplicities and six relationship kinds. | [PlantUML](../diagrams-plantuml/type-uml-class.md) | [JavaScript](../diagrams-js/type-uml-class.md) |
| <a id="db-schema"></a>Database schema | Which columns form a composite key and which foreign key points to the account? Composite key, foreign key and index annotations. | [PlantUML](../diagrams-plantuml/type-db-schema.md) | [JavaScript](../diagrams-js/type-db-schema.md) |

## Work and time

| Category | Reader’s question | PlantUML | JavaScript |
| --- | --- | --- | --- |
| <a id="flowchart"></a>Flowchart | Which outcome sends a request back for another attempt? One decision and retry loop. | [PlantUML](../diagrams-plantuml/type-branching-process.md) | [JavaScript](../diagrams-js/type-branching-process.md) |
| <a id="sequence"></a>Sequence | Who calls whom and which response returns first? Calls and responses between named participants. | [PlantUML](../diagrams-plantuml/type-sequence.md) | [JavaScript](../diagrams-js/type-sequence.md) |
| <a id="state"></a>State machine | Which event and guard allow a transition? One guarded state machine. | [PlantUML](../diagrams-plantuml/type-state-machine.md) | [JavaScript](../diagrams-js/type-state-machine.md) |
| <a id="steps"></a>Steps | How does a new editor publish a verified change? Three numbered actions with icons. | [PlantUML](../diagrams-plantuml/type-steps.md) | [JavaScript](../diagrams-js/type-steps.md) |
| <a id="timeline"></a>Timeline | Which releases share a date, and how long separates the next event? Calendar milestones, including simultaneous events. | [PlantUML](../diagrams-plantuml/type-timeline.md) | [JavaScript](../diagrams-js/type-timeline.md) |
| <a id="swimlane"></a>Swimlane | Who owns the next step after each decision? Owner columns with a cross-lane branch. | [PlantUML](../diagrams-plantuml/type-swimlane.md) | [JavaScript](../diagrams-js/type-swimlane.md) |
| <a id="loop"></a>Loop | How does feedback from each release change the next hypothesis? One closed cycle and an evidence store. | [PlantUML](../diagrams-plantuml/type-loop.md) | [JavaScript](../diagrams-js/type-loop.md) |
| <a id="gantt"></a>Gantt | When does Review follow Draft, and on which date is Publish scheduled? Dated tasks, a dependency and a milestone. | [PlantUML](../diagrams-plantuml/type-gantt.md) | [JavaScript](../diagrams-js/type-gantt.md) |
| <a id="process"></a>Process | Who handles an item at each stage and what do they hand over? Linear or staged handoff with a named payload. | [Linear](../diagrams-plantuml/type-linear-process.md) · [Staged](../diagrams-plantuml/type-staged-process.md) | [Linear](../diagrams-js/type-linear-process.md) · [Staged](../diagrams-js/type-staged-process.md) |
| <a id="kanban"></a>Kanban | Which work is blocked or at the work-in-progress limit? Dated snapshot with WIP limits and a blocker. | [PlantUML](../diagrams-plantuml/type-kanban.md) | [JavaScript](../diagrams-js/type-kanban.md) |
| <a id="journey"></a>User journey | At which stage does a customer need reassurance? Actions and qualitative sentiment by stage. | [PlantUML](../diagrams-plantuml/type-journey.md) | [JavaScript](../diagrams-js/type-journey.md) |
| <a id="service-blueprint"></a>Service blueprint | What does a customer see during booking and which hidden work supplies the result? One visible-to-hidden boundary and handoff. | [PlantUML](../diagrams-plantuml/type-service-blueprint.md) | [JavaScript](../diagrams-js/type-service-blueprint.md) |
| <a id="story-map"></a>Story map | Which stories complete the first release of a booking journey? Activities with a first-release cut. | [PlantUML](../diagrams-plantuml/type-story-map.md) | [JavaScript](../diagrams-js/type-story-map.md) |
| <a id="event-modeling"></a>Event modeling | How does a user command become a stored event and a read model? One command, event and read model. | [PlantUML](../diagrams-plantuml/type-event-modeling.md) | [JavaScript](../diagrams-js/type-event-modeling.md) |

## Relationships and dependencies

| Category | Reader’s question | PlantUML | JavaScript |
| --- | --- | --- | --- |
| <a id="er"></a>ER / data model | What identifies an entity and how many related records may it have? Primary and foreign keys with optional one-to-many cardinality. | [PlantUML](../diagrams-plantuml/type-entity-relationship.md) | [JavaScript](../diagrams-js/type-entity-relationship.md) |
| <a id="git-graph"></a>Git graph | Which commits are the parents of a merge and which patch was copied? Merge parents and distinct cherry-pick provenance. | [PlantUML](../diagrams-plantuml/type-git-graph.md) | [JavaScript](../diagrams-js/type-git-graph.md) |
| <a id="roadmap-tree"></a>Roadmap tree | Which skills or tasks belong to each branch of a central topic? Two-sided topic tree with branches extending left and right. | [PlantUML](../diagrams-plantuml/type-roadmap-tree.md) | [JavaScript](../diagrams-js/type-roadmap-tree.md) |
| <a id="mind-map"></a>Mind map | Which subtopics belong to each part of one topic, read left to right (default) or top to bottom (`direction: "vertical"`)? Pills with one branch port per parent, ready to fold in HTML. | — | [JavaScript](../diagrams-js/type-mind-map.md) |
| <a id="tree"></a>Tree | What belongs under each parent, and which leaf is an independent prerequisite? Task hierarchy with one independent prerequisite. | [PlantUML](../diagrams-plantuml/type-task-tree.md) | [JavaScript](../diagrams-js/type-task-tree.md) |
| <a id="file-tree"></a>File tree | How is a repository or directory hierarchy organized on disk, and what is the role of each key path? Indented folder tree with bound callout cards. | — | [JavaScript](../diagrams-js/type-file-tree.md) |
| <a id="org-chart"></a>Org chart | Who manages the support teams, and where should an incident be escalated? Direct reports and a separate escalation link. | [PlantUML](../diagrams-plantuml/type-org-chart.md) | [JavaScript](../diagrams-js/type-org-chart.md) |
| <a id="fishbone"></a>Fishbone | Which groups of causes could explain slow check-in? Two cause groups for one observed effect. | [PlantUML](../diagrams-plantuml/type-fishbone.md) | [JavaScript](../diagrams-js/type-fishbone.md) |
| <a id="dependency"></a>Dependency graph | Which libraries share a dependency and where is the build cycle? Directed graph with fan-in and a cycle. | [PlantUML](../diagrams-plantuml/type-dependency.md) | [JavaScript](../diagrams-js/type-dependency.md) |
| <a id="sbgn"></a>SBGN | Which pool is consumed, what is produced, and which factor modulates this step? Process-description fragment with three arc roles. | [PlantUML](../diagrams-plantuml/type-sbgn.md) | [JavaScript](../diagrams-js/type-sbgn.md) |
| <a id="requirement-traceability"></a>Requirement traceability | Which requirements have implementation and verification evidence? One verified requirement and one coverage gap. | [PlantUML](../diagrams-plantuml/type-requirement-traceability.md) | [JavaScript](../diagrams-js/type-requirement-traceability.md) |
| <a id="schedule-network"></a>Schedule network | Which dependency path sets the finish time and how much slack remains? Two paths with stated durations and slack. | [PlantUML](../diagrams-plantuml/type-schedule-network.md) | [JavaScript](../diagrams-js/type-schedule-network.md) |

## Measurements and comparisons

| Category | Reader’s question | PlantUML | JavaScript |
| --- | --- | --- | --- |
| <a id="quadrant"></a>Quadrant | Which changes combine low effort with high impact? Two numerical thresholds and a boundary case. | [PlantUML](../diagrams-plantuml/type-quadrant.md) | [JavaScript](../diagrams-js/type-quadrant.md) |
| <a id="radar"></a>Radar / Spider | How do two profiles compare on five equally scaled dimensions? Two series across five axes with a shared scale. | — | [JavaScript](../diagrams-js/type-radar.md) |
| <a id="polar"></a>Polar chart | How does one measure vary around a cycle? One series around four cyclic categories. | — | [JavaScript](../diagrams-js/type-polar.md) |
| <a id="pyramid"></a>Pyramid / funnel | Does tier width stand for rank or a measured drop in volume? PlantUML ranks tiers; JavaScript also computes the quantitative funnel. | [PlantUML](../diagrams-plantuml/type-pyramid.md) | [JavaScript](../diagrams-js/type-pyramid.md) |
| <a id="bar"></a>Bar chart | How do resolved tickets compare across queues on a common count scale? Nonnegative counts on a zero baseline. | [PlantUML](../diagrams-plantuml/type-bar.md) | [JavaScript](../diagrams-js/type-bar.md) |
| <a id="waterfall"></a>Waterfall | Which signed changes explain the difference between two totals? A start total, signed contributions and the end total. | — | [JavaScript](../diagrams-js/type-waterfall.md) |
| <a id="treemap"></a>Treemap | What share of the total does each component occupy? Flat shares with short labels. | [PlantUML](../diagrams-plantuml/type-treemap.md) | [JavaScript](../diagrams-js/type-treemap.md) |
| <a id="heatmap"></a>Heatmap | Which row and column combinations have high, low, zero or missing values? Rectangular numeric data with explicit missing values. | — | [JavaScript](../diagrams-js/type-heatmap.md) |
| <a id="line"></a>Line chart | How did two queues change over unequal day intervals, including a missing reading? Uneven time intervals and a visible gap. | [PlantUML](../diagrams-plantuml/type-line.md) | [JavaScript](../diagrams-js/type-line.md) |
| <a id="scatter"></a>Scatter plot | How does elapsed time vary with batch size? Two numeric axes with a marked coincident observation. | [PlantUML](../diagrams-plantuml/type-scatter.md) | [JavaScript](../diagrams-js/type-scatter.md) |
| <a id="sankey"></a>Sankey | How much flow leaves each branch and recombines at the next one? Conserved flow through one split and merge. | — | [JavaScript](../diagrams-js/type-sankey.md) |
| <a id="wardley"></a>Wardley map | Where is each dependency on the value chain, and which capability is evolving? Four evolution stages and one planned move. | [PlantUML](../diagrams-plantuml/type-wardley.md) | [JavaScript](../diagrams-js/type-wardley.md) |
| <a id="unit-grid"></a>Unit Grid | How much of one hundred audited tickets met their response target? One hundred equally sized units. | [PlantUML](../diagrams-plantuml/type-unit-grid.md) | [JavaScript](../diagrams-js/type-unit-grid.md) |

## Objects and spatial regions

| Category | Reader’s question | PlantUML | JavaScript |
| --- | --- | --- | --- |
| <a id="exploded"></a>Exploded axonometric | In what order do the separated parts fit together? Rectangular parts along a common vertical axis. | — | [JavaScript](../diagrams-js/type-exploded.md) |
| <a id="axonometric-plan"></a>Axonometric plan | Which zone contains an object on an oblique floor plan? Adjacent rectangular zones and a placed object. | — | [JavaScript](../diagrams-js/type-axonometric-plan.md) |
| <a id="venn"></a>Venn | Which items belong to one set, the other set, or both? Two sets with qualitative overlap. | [PlantUML](../diagrams-plantuml/type-venn.md) | [JavaScript](../diagrams-js/type-venn.md) |
