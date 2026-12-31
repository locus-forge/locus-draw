# Strict Semantic Templates

Use these JavaScript template objects when a model can state the diagram as facts
and the case fits the template exactly. The trusted package owns coordinates,
dimensions, styling, routing, text fitting, geometry checks, and scene output.

## Selection and precedence

| Question | Use the strict template when | Use the custom path when |
| --- | --- | --- |
| Is `c4.container` required? | Use its fixed positions for a requested or existing spec with 2–6 internal containers and at most 8 relationships. | For new [C4 views](type-c4-container.md), compose the real boundaries, store shapes and directed paths. Preserve a supplied layout on redraw. |
| What calls, handoffs, gates, or returns happen, and in what order? | Use [classic sequence](type-sequence.md) for an ordered trace of calls, returns, async sends and local actions. Add phases and one optional note per message. | Use a custom layout for concurrency, alternatives, loops, activation bars or richer protocol semantics. |
| Who owns each activity and handoff? | Use `flow.swimlane` for horizontal owner rows in a bounded acyclic workflow with 2–5 owners when owner columns matter more than message order. | Default end-to-end handoffs and quality gates to `sequence.interaction`. For top-down handoffs in owner columns, follow the [worked JS swimlane](type-swimlane.md). Use custom composition or split views for shapes and graphs outside the template limits. |
| Which distinct owners act concurrently across ordered process stages? | Only when the process is a genuinely dense lane × stage matrix (passing the hard stop conditions below) with cycles/retries, explicit phase bands, or more activities than `flow.swimlane` accepts: `flow.band`. | End-to-end processes, handoffs, and quality gates default to `sequence.interaction`. Do not use `flow.band` if any hard stop condition below triggers; split views above 3 bands, 6 lanes, 12 stages, or 28 nodes. |
| Which combinations have high, low or missing measurements? | `chart.heatmap` lays out a rectangular numeric matrix and its scale. | For a matrix of roles and permissions, use the [access matrix](type-dp-security-matrix.md). |

Use a strict template when it preserves the meaning and its built-in layout
fits the required view. Check whether you are declaring a fresh specification
or converting an existing source.
Existing source conversion goes to semantic redraw even when its visible
result resembles a strict template.

## Shared authoring contract

- Supply plain objects in JavaScript source containing only the fields listed below. Unknown
  root or nested fields fail validation.
- Every `id` matches `^[A-Za-z][A-Za-z0-9_-]{0,63}$`. IDs are unique across all
  entity collections in one document.
- Strings must be non-empty after trimming. Limits count the trimmed string.
- Never supply geometry such as `x`, `y`, `width`, `height`, `points`, or
  `ports`. Never supply raw styling such as `color`, `strokeColor`, `fillStyle`,
  or hex values such as `#1e3a8a`.
- Keep each diagram case-sized. Prefer one question, one reading order, and
  short labels. Split a view or use the custom path instead of weakening facts
  to fit a cap.
- Every template accepts optional root `palette`: `semantic-neutral`,
  `change-diff`, `high-contrast`, or `c4-blue`. Optional `status`, only
  on the entity types listed below, is `added`, `changed`, `removed`,
  or `risk`. These are semantic choices, not arbitrary style fields.

## Palettes and status

The four palette names are `semantic-neutral`, `change-diff`, `high-contrast`,
and `c4-blue`. `c4-blue` is a descriptive preset name, not a claim that C4
prescribes colors. The root palette applies to the complete template.
Per-element palettes, raw colors, nested style objects, and token bags are
rejected as unknown fields.

`status` is separate from semantic kind or type. It is accepted only on C4
containers and relationships, sequence participants and messages, swimlane
activities and transitions, and band nodes (not band edges). Node status becomes
`Status: <Label>` in a measured badge, composed as
`<existing badge> · Status: <Label>` when a technology or activity-type badge
already exists. Edge status appends ` · Status: <Label>` to existing text; an
unlabeled swimlane transition receives the status-only label.

A classic sequence always explains the message kinds used in a key below the lifelines.
With `presentation` omitted, an explicit-palette sequence containing both `call` and `return` messages adds
the fixed `Call` solid / `Return` dashed legend between the title and
participant headers. Palette omission, one-kind messages, and status-only
differences add no legend and reserve no extra band. C4 and swimlane templates
never add an automatic legend; `flow.band` composes its own (see below).
Omitting `presentation`, `palette` and `status` preserves the legacy normalized value and
scene JSON under the same seed and clock.

## `c4.container`: internal structure

This opt-in template has fixed positions and unbound arrows. Use [manual placement](layout.md#custom-composition)
when a path or a return needs its own space. Component views open one container.

Allowed fields and limits:

- Root: `template`, `title`, `system`, optional `relationships`, `palette`.
- `title`: at most 80 characters.
- `system`: `id`, `name` (60), `description` (160), `containers`.
- Each container: `id`, `name` (60), `description` (160), `technology` (60),
  and optional exact `iconId` and `status`.
- `containers`: 2-6. `relationships`: 0-8, further bounded by unique unordered
  pairs: effective maximum `min(8, n * (n - 1) / 2)` for `n` containers.
- Each relationship: `id`, `from`, `to`, `description` (100), and optional
  `technology` (60) and `status`. Endpoints reference container IDs.
- Self-links and duplicate or reverse unordered endpoint pairs are invalid.
  Choose the dominant direction; put a meaningful reverse interaction in
  annotation or another view.
- C4 strings are trimmed and length-limited; unlike sequence and swimlane, this
  v1 schema does not add a single-line-only check. Still use short phrases so
  the result stays readable.
- No automatic legend, C4 stereotypes or external collaborators are rendered;
  append a visible key below `result.scene.bounds()` via `result.scene.text(...)`
  for standalone exports, or compose standard C4 views manually with `Scene`.

Minimal valid object for your JavaScript source:

```js
const spec = {
  "template": "c4.container",
  "title": "Review runtime",
  "system": {
    "id": "review-system",
    "name": "Review system",
    "description": "Runs an internal code review workflow.",
    "containers": [
      {
        "id": "workflow",
        "name": "Trusted workflow",
        "description": "Coordinates review sessions.",
        "technology": "Node.js"
      },
      {
        "id": "artifacts",
        "name": "Task artifacts",
        "description": "Stores review evidence.",
        "technology": "Filesystem"
      }
    ]
  },
  "relationships": [
    {
      "id": "workflow-artifacts",
      "from": "workflow",
      "to": "artifacts",
      "description": "writes evidence"
    }
  ]
};
```

This view structurally supports internal containers and their directed
dependencies. Names, descriptions, technologies, people, gate state, timing,
parallelism, and call order are annotation or omitted facts, not native C4 v1
structure.

A failed build returns stable diagnostic `code` and `path` values and never
exposes a partial scene.

## `sequence.interaction`: ordered calls and returns

Use `sequence.interaction` for ordered end-to-end handoffs, quality gates,
self-checks, and phased interaction traces rather than stretching a sequential
chain across a sparse lane-by-stage grid.

Allowed fields and limits:

- Root: `template`, `title`, `participants`, `messages`, optional `notes`,
  `phases`, `palette`, `presentation`.
- `title`: single-line, at most 80 characters.
- Participants: 2-6; fields `id`, `name` (single-line, 60), optional `status`.
- Messages: 1-18 in top-to-bottom semantic order; fields `id`, `from`, `to`,
  `label` (single-line, 100), and optional `kind`, `status`.
- For new sequences set `presentation: "classic"`. It accepts `kind: "call"`
  (default), `"return"` or `"async"`. Omit `presentation` to reproduce the
  original layout, which accepts only `"call"` and `"return"`.
- Self-messages (`from === to`) are valid and render as a compact right-side
  U-loop beside the participant's lifeline.
- Notes: 0-12; fields `id`, `message`, `text` (single-line, 160). A message can
  own at most one note. Notes render in a measured right-hand rail connected by
  dashed leaders.
- Phases: 0-8; fields `id`, `beforeMessage`, `label` (single-line, 60). Each
  phase renders a labeled dashed divider across the lifeline band immediately
  before `beforeMessage`. A message can host at most one phase divider, and
  phase IDs share the document's single ID namespace.
- Message endpoints reference participant IDs. Repeated, reverse, and self
  participant pairs are valid because message order is semantic.

Minimal valid object for your JavaScript source:

```js
const spec = {
  "template": "sequence.interaction",
  "presentation": "classic",
  "title": "Review request",
  "participants": [
    { "id": "operator", "name": "Operator" },
    { "id": "workflow", "name": "Review workflow" }
  ],
  "messages": [
    {
      "id": "start",
      "from": "operator",
      "to": "workflow",
      "label": "start review"
    },
    {
      "id": "result",
      "from": "workflow",
      "to": "operator",
      "label": "Review findings",
      "kind": "return"
    }
  ],
  "notes": [
    {
      "id": "evidence",
      "message": "result",
      "text": "Findings reference task evidence."
    }
  ]
};
```

This v1 view structurally supports participant endpoints, message array order,
message kind, self-messages and phase dividers. A note may mention
concurrency, an alternative, or a loop, but that is annotation only:
never claim native concurrency, `alt`, or `loop` semantics from this template.

The compiler owns participant spacing, lifeline length, event rows, phase
dividers, right-rail notes, label fitting, colors, and arrow geometry.
Participant order is left to right; message order is top to bottom. A `return`
uses a dashed arrow, so direction is not encoded by color alone. Sequence specs
never acquire or inspect an asset registry.

In classic presentation, use solid filled tips for calls, dashed arrows for
returns and solid open tips for async sends. Keep each condition in the
caption, such as `[valid] Queue text`. The template numbers it once and places
it beside the sender, clear of intervening lifelines. A phase groups rows
until the next divider. The template draws no activation bars or contact dots.
Print labels are standard here. Passing `{ style: "handwritten" }` to the builder
keeps the same line and tip meanings with a hand-drawn appearance.

With `presentation` omitted, within a phase a return pairs with the latest unanswered call between the
same participants in the opposite direction. A 6-unit solid stroke joins
the two contacts on each lifeline. A self-message joins the two ends of its loop on the same lifeline.
Overlapping strokes share the first call's color. A contact outside a span
gets a 9-unit filled dot. These marks group rows visually and imply no
elapsed time. Use a custom scene when the trace needs explicit correlations.

In this older presentation all tips are open and measure 16 scene units. Message metadata keeps the logical
path, including self-message corners. The editable arrow also contains the
short terminal segments. Message element IDs start with the arrow and
caption, followed by any dots. Spans belong to the participant.

`buildDiagramSpec` emits a `LOW_READABILITY_SCALE` warning (without failing
`ok`) when message labels (classic `14–15 px`, original `11–13 px`) or right-rail notes (classic `11–14 px`, original `11–12 px`)
scale below `9.5 px` at a `1280 px` display width against the fitted HTML/SVG
frame (including stroke extents and default padding: `24 px`, or `20 px` for
`t3-html`). For a fixed width, run
`inspectSceneQuality(result.scene, { targetDisplayWidth })` to check message
and note sizes at that width. For a pannable trace, omit the width and
check the exchanges at reading zoom. The sequence metadata survives
`toObject()` and `toSnapshot()`. General scenes and
reloaded raw `.excalidraw` JSON—which drops in-memory `sequenceText` metadata to
keep the Excalidraw file format byte-compatible—use `inspectSceneQuality`'s
content-bounds primary-font check instead. Follow the [scene checks](checks.md)
before acting on a width warning.

## `flow.swimlane`: bounded owner-handoff DAG

Allowed fields and limits:

- Root: `template`, `title`, `lanes`, `activities`, `transitions`, optional `palette`.
- `title`: single-line, at most 80 characters.
- Lanes: 2-5; fields `id`, `label` (single-line, 48). Every lane has at least
  one activity.
- Activities: 2-16; fields `id`, `lane`, `type`, `title` (single-line, 80).
  Optional `status` is supported. `type` is `step`, `decision`, or `artifact`.
- Transitions: 1-24; fields `id`, `from`, `to`, and optional `label`
  (single-line, 48), `status`. Directed endpoint pairs are unique; self-links are invalid.
- The activity graph must be acyclic. Longest-path depth is 0-6, and each
  `(lane, depth)` cell contains at most 3 activities.

Minimal valid object for your JavaScript source:

```js
const spec = {
  "template": "flow.swimlane",
  "title": "Review handoff",
  "lanes": [
    { "id": "agent", "label": "Agent" },
    { "id": "owner", "label": "Owner" }
  ],
  "activities": [
    {
      "id": "draft",
      "lane": "agent",
      "type": "artifact",
      "title": "Draft review"
    },
    {
      "id": "accept",
      "lane": "owner",
      "type": "decision",
      "title": "Accept review?"
    }
  ],
  "transitions": [
    {
      "id": "request-gate",
      "from": "draft",
      "to": "accept",
      "label": "request gate"
    }
  ]
};
```

This view structurally supports owner-lane membership, activity type, directed
handoffs, DAG reachability/depth, and fork/join topology. Activity and
transition array order only breaks layout/routing ties; it is not workflow
order evidence.

The compiler owns horizontal causal columns, measured owner-lane heights,
parallel activity stacking, route geometry, colors, and label fitting. All
activities are editable rectangular `nodeCard` elements. Their measured badge
communicates the semantic type; steps and decisions use distinct accent
treatments, while artifacts use a dashed outer frame. Decision shapes remain
rectangles for native Excalidraw binding compatibility. Every transition has
native start/end bindings that the compiler validates before success; callers
cannot pass a flag that disables them, and failures are reported as
`NATIVE_BINDING_ERROR`.

## `flow.band`: banded process ribbon

Use this template **only** when the flow is a genuinely dense matrix of distinct
concurrent owners crossed by ordered stages. End-to-end processes, linear
handoffs, and quality gates default to `sequence.interaction`.

**Hard stop conditions — do NOT use `flow.band` when any of these holds:**

1. Matrix cell occupancy is `< 45–50%` (a sparse diagonal staircase).
2. `> 50%` of stages have only `1` active lane (a sequential chain disguised as a matrix).
3. Lanes are internal subsystems or ADRs of a single service rather than genuinely
   distinct concurrent owners or actors.

When any stop condition triggers, switch to `sequence.interaction` or custom JS composition.

Allowed fields and limits:

- Root: `template`, `title`, optional `subtitle`, `palette`, `legend`, `locale`,
  `layout`, plus `lanes`, `stages`, `nodes`, and `edges` (`transitions` are not
  used here).
- `locale`: `"en"` (default) or `"ru"`. Localizes the generated legend heading
  and entries deterministically without reading host `Intl` settings.
- `title`: single-line, at most 80 characters; `subtitle` at most 120.
- Lanes: 2-6; fields `id`, `label` (48), optional `sublabel` (48).
- Stages: 1-12; fields `id`, optional `label` (32). Stage order is the array
  order; nodes never name a stage by number.
- Nodes: 1-28; fields `id`, `lane`, `stage`, `type`, `title` (80), optional
  `icon`, `details` (up to 4 lines of 60), `status`. `type` is `actor`, `agent`,
  `artifact`, `decision`, or `step`. At most 3 nodes per `(lane, stage)` cell.
- Edges: 0-40; fields `from`, `to`, optional `id`, `label` (48), `kind`. `kind`
  is `primary` (default), `provenance`, or `feedback`.
- `layout.maxBandWidth`: 800-2700, default 2400. The only pixel value the author
  may supply, and it is a budget for the medium, not a coordinate.
- The `primary` subgraph must be acyclic. A back edge is legal only when it is
  marked `feedback` — that is how a retry or review loop is expressed.

Minimal valid object for your JavaScript source:

```js
const spec = {
  "template": "flow.band",
  "title": "Review loop",
  "lanes": [
    { "id": "operator", "label": "Operator" },
    { "id": "agent", "label": "Agent" }
  ],
  "stages": [{ "id": "ask" }, { "id": "answer" }],
  "nodes": [
    {
      "id": "question",
      "lane": "operator",
      "stage": "ask",
      "type": "actor",
      "title": "Question"
    },
    {
      "id": "draft",
      "lane": "agent",
      "stage": "answer",
      "type": "agent",
      "title": "Draft answer"
    }
  ],
  "edges": [{ "from": "question", "to": "draft", "label": "prompt" }]
};
```

The engine owns band wrapping, stage column widths, lane heights, routing, and
the legend. It composes the legend from the archetypes, edge kinds, and statuses
the diagram actually uses; `legend: "none"` removes it.

Routing uses grid-aware orthogonal corridors with port-slot spreading, separated
antiparallel side loops, and parallel cross-band vertical tracks. When preferred
corridors cross an obstacle, endpoint card, or earlier route collinearly, it
searches bounded alternate side pairs and then a fallback routing ladder,
keeping the lowest-defect route. When a congested graph still leaves no clean
route, the internal router can return its least-bad route with a crossing
warning. This does not guarantee a successful public build: subsequent geometry
validation may report `arrow-through-block` and return `GEOMETRY_ERROR` with no
scene. The contract's warning-only fallback is therefore an unresolved
public-boundary gap, not a guarantee to give callers.
Warnings never fail the build by themselves; an independent geometry error can.
Diagnostic policy uses `fix-spec`, `accept`, `split`, or `escalate`. Lost text, overlapping cards, an
arrow through an unrelated card, or an over-width scene remain hard failures.

This view structurally supports lane membership, stage order, node archetype,
edge direction and kind, retry/feedback cycles, and engine-owned band wrapping.
It does not model time durations, concurrency semantics, or nested subprocesses.

A congested route is exposed as the `EDGE_THROUGH_NODE` warning in build
diagnostics. Other readability warnings include `EDGE_CROSSINGS`,
`COLLINEAR_EDGE_OVERLAP`, `SPARSE_BAND_MATRIX`, `LOW_READABILITY_SCALE`,
`LABEL_OVERLAP`, `ASPECT_RATIO`, and `TEXT_SHRUNK_TO_MIN`. A successful scene
has native start/end arrow bindings. Two builds of one spec are byte-identical:
the clock is not an input to this template, and ids depend only on the seed and
creation order.

## `chart.heatmap` measurements by row and column

Pass row names, column names and a rectangular array of finite numbers or `null`.
Array order determines placement. Row names must be distinct within their axis,
as must column names. The default scale spans the measured values. Set an
inclusive two-number `range` to compare multiple matrices on one scale.
Out-of-range values and incorrect row lengths produce diagnostics before a scene is built.

```js
const spec = {
  "template": "chart.heatmap",
  "title": "Failed requests",
  "rows": ["Search", "Orders"],
  "columns": ["Mon", "Tue"],
  "values": [[0, 18], [null, 37]]
};
```

The [complete heatmap](type-heatmap.md) shows the measured zero, the missing
cell and the generated legend. A constant range uses one color. An all-missing
matrix with no explicit range has a missing-data key only.

## Label density

Default to load-bearing labels. Label outcomes, gates, and material handoffs.
Omit a transition label when the source/target titles and arrow direction
already state the same fact. For C4, label each dependency with the carried
action or data. For sequence, every message label is required and should name
the interaction, not repeat participant names. Do not trade traceability for
fewer characters: labels stay short, but IDs and visible text must preserve the
fact a reviewer needs to locate.

## Trusted runner

Keep the authored template in a JavaScript file. After one of the `const spec = ...`
examples above, build and save it through the root API:

```js
import { buildDiagramSpec } from "@locus-forge/locus-draw";

const result = buildDiagramSpec(spec, { seed: 42 });
if (!result.ok) {
  throw new Error(JSON.stringify(result.diagnostics, null, 2));
}
result.scene.write("out/diagram.excalidraw");
```

Run `node semantic-diagram.mjs`. Rendering PNG is a separate caller decision.
Existing JSON files remain supported imports: parse them into an object and
pass it to the same function. This compatibility route is not the default
agent authoring workflow.

## Validate, repair, or fall back

1. Run `buildDiagramSpec` with a fixed seed. Success requires schema validation
   and clean geometry; a failed result has diagnostics and no partial scene.
2. Return only each diagnostic's `code`, `path`, `message`, and optional `hint`
   to the authoring model. Ask it to repair the JavaScript spec at those paths.
3. Retry at most twice with the same facts and seed. Never silently invent or
   delete entities, reverse endpoints, change `kind`/`type`, truncate meaning,
   or add unknown fields to make validation green.
4. If the same semantic limit remains, use the honest fallback: split the case
   or switch to the path named in the selection table. A concurrency /
   alternative / loop requirement or an over-cap case is a view-selection
   failure, not geometry to patch. Default end-to-end processes, handoffs, and
   quality gates to `sequence.interaction`. Use `flow.band` only for dense
   matrices that pass all three checks above.

After success, inspect the rendered image for readable scale, clear reading
order, clipped text, arrow-through-card collisions, and whether the visual
grammar matches the intended question. Validation proves the compiler contract;
it does not prove every diagram claim.

## Evidence and editability boundary

The original evidence is direct review of three agent-workflow cases across
C4, sequence, and swimlane. Band has separate process-ribbon fixtures and a
design contract; it was not a fourth case in that historical comparison.
That evidence supports case-sized view selection and authoring guidance.
It does not establish a general weak-model benchmark, pixel superiority,
lossless conversion, or universal workflow coverage.

Every output contains ordinary individually editable Excalidraw elements.
Only `flow.swimlane` and `flow.band` emit native bound connectors that follow
moved endpoints. C4 and sequence arrows are editable but intentionally unbound;
do not describe all templates as equally move-safe.
