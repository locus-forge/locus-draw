---
title: Semantic redraw
type: guide
status: active
updated: "2026-12-27T22:00:44Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=654"
description: "Documents how to redraw an existing architecture and recover compatible input."
---

# Semantic redraw of an architecture

Use a JavaScript module to turn an existing C4 view, component map or skill
chain into an editable Excalidraw diagram. Preserve the original actors,
boundaries, dependencies and flow direction. Keep durable state visible
when it explains how the system works.

## Choose the grouping first

1. List the boundaries in the source. Decide whether phases, layers or owners
   best explain them. Use the same ordering principle throughout.
2. List the services, actors and stores within each boundary. Give each
   a named `layout.node` block and a short statement of its role.
3. Compose related blocks with `layout.row` and `layout.column`. Place groups
   in `layout.section`. A single actor or store can stand alone.
4. Connect named blocks with `layout.connect`. Check direction and labels
   against the original relationships.

## Render the bundled skill-chain diagram

The built-in example groups the Locus skills by work phase and places durable
state and runtime surfaces in their own band. Each relationship keeps its
direction and crosses a phase boundary only when the source supports it.

```sh
npx --no-install locus-draw example architecture-semantic-redraw --out-dir out/skill-chain
```

## Check the module

Run the `.mjs` file in a project with Draw installed. Correct unknown icon
IDs, duplicate variables and missing endpoints in the source. Inspect the
result for misplaced sections, unreadable labels and paths crossing cards.
Rebuild after each change.

## Data-only redraw specifications

The `semantic-redraw-spec` command accepts existing data-only specifications.
For a model that must produce this JSON shape, use the
[compatibility prompt](#compatibility-prompt-for-semantic-redraw-spec).

Choose one representation per card.

- For an icon panel, omit `figure`, choose an allowed `iconId` and provide 1–3 bullets.
- For a semantic card, set `figure` to `card`, `bullets`, `badge`, `actor`,
  `store`, `queue`, `decision` or `note`. The renderer owns icons, coordinates,
  colors and styles.

The document may choose one optional root `palette`:
`semantic-neutral | change-diff | high-contrast | c4-blue`. The renderer maps
figure meaning to a restrained private accent; the model never chooses tokens
or per-card colors. Actor, activity/control, evidence, and context are the four
stable color groups. Legacy cards use the context treatment in a mixed
document. Omitting `palette` preserves the complete existing output.

Routing and label placement are renderer-owned and obstacle-aware: connectors
detour around the cards they do not touch and around earlier routes and labels,
and labels then slide along their own lines until they clear card text and each
other, stepping off the line only when the edge is too short to slide along. The
write result carries a `geometry` summary — counts of `arrow-through-block`,
`label-overlap`, and `block-overlap` — and repeats those defects in `warnings`.
Judge a redraw by `geometry.issues`, not by card or edge counts; a diagram with
few edges can still be unreadable, and one with many can be clean. Pass
`failOnGeometry` to `writeSemanticRedrawDiagram` to turn those defects into a hard
failure, or `routing: "orthogonal"` to restore the pre-0.3.11 single-bend route
that ignores everything in its way.

On the CLI, the command fails before writing when bullets are strings, icon ids
are unknown, edge endpoints are missing, section order is duplicated, or every
card uses the same icon. Model-supplied edge directions are advisory by default;
the renderer warns and uses inferred geometry unless `--strict-edge-directions`
is passed:

```bash
locus-draw semantic-redraw-spec semantic-redraw.json \
  --out out/semantic-redraw.excalidraw --strict-edge-directions
```

`card`, `actor`, `store`, `queue`, and `decision` can be connected.
`bullets`, `badge`, and `note` cannot be edge endpoints. A `decision` requires
at least two distinctly labeled outgoing edges. Actor/store assets and all
other decorations are renderer-owned. Omitting `figure` preserves the legacy
icon-panel grammar. Color never replaces these written cues, decision labels,
or relationship dash patterns. The redraw adds no automatic legend.

## Annotate an existing SVG

To preserve a finished illustration as a single image, load the SVG from
the working directory and add native annotations around it. Save this as
`annotate.mjs` next to `architecture.svg` and run `node annotate.mjs` there.

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.embedSvg("architecture.svg", 40, 118, 1180, 994);
scene.text(40, 24, "Architecture review", { size: 28, width: 1180, align: "center" });
scene.write("review.excalidraw");
```

The image moves as one object. Use semantic redraw when readers need to
move the individual cards or edit relationships. For a pure hierarchy or
a sequence of process steps, see
[tree specifications](../guides/javascript-authoring.md#tree-layout-and-data-only-specs).

## Compatibility prompt for `semantic-redraw-spec`

Use this prompt only when the consumer expects a data-only specification.

```text
Produce one JSON document for the semantic-redraw-spec command.

Task:
Create a semantic redraw source spec for an editable Excalidraw architecture
diagram. A trusted renderer will validate this JSON and turn it into
Excalidraw. Your output must be data only.

Output format:
Return only valid JSON. Do not wrap it in Markdown. Do not include comments,
TypeScript, JavaScript, imports, function calls, coordinates, console logs, or
explanations.

Diagram goal:
The diagram must explain the source architecture as sections, cards, and edges.
It must be understandable without reading the source code or the prompt.

Hard rules:
1. Every card must belong to exactly one section.
2. Every card id must be unique.
3. Every edge `from` and `to` must reference an existing card id.
4. Prefer one semantic `figure` from this exact list:
   `card`, `bullets`, `badge`, `actor`, `store`, `queue`, `decision`, `note`.
5. For `card`, `actor`, `store`, `queue`, `decision`, or `note`, provide
   `title` and at most one short `description`. Do not provide `iconId`,
   `bullets`, or `badge`.
6. For `bullets`, provide `title` and 1-5 short bullet strings. For `badge`,
   provide `title` and one short written `badge` classification.
7. `card`, `actor`, `store`, `queue`, and `decision` may be edge endpoints.
   `bullets`, `badge`, and `note` may not.
8. Every decision must have at least two outgoing edges with distinct,
   non-empty labels.
9. You may choose one optional root `palette` from exactly:
   `semantic-neutral`, `change-diff`, `high-contrast`, or `c4-blue`.
10. Do not add icons, SVG, coordinates, sizes, ports, colors, palette/status
   overrides, style objects, token bags, or arbitrary fields to a card,
   section, or edge. The trusted renderer owns presentation.
11. A legacy card may omit `figure` only when preserving an older spec. It must
    keep an allowed `iconId` and 1-3 bullet strings. Do not mix legacy and
    explicit card fields.
12. `bullets` must always be an array of strings. A single bullet is still an
    array, for example `["standard project"]`, never `"standard project"`.
13. Do not use placeholder words such as "stuff", "things", or "misc".
14. Sections must represent real boundaries, layers, phases, owners, or
    repository areas. Do not create a large section around a single unrelated
    item.
15. Edges must represent real dependency, ownership, data flow, lifecycle flow,
    support, feedback, or provenance relationships.
16. Do not include coordinates or sizes. The trusted renderer places sections,
    cards, and arrows.
17. Do not include `direction` in edges. The trusted renderer infers direction
    from the placed cards.
18. For support relationships, `from` is the supporting component and `to` is
    the supported component. Use label `"supports"`, not `"supported by"`.
19. If you cannot satisfy the schema, return the error object described below
    instead of a partial diagram.

Allowed `iconId` values:
[
  "api_connector",
  "agent_planner",
  "audit_log",
  "cloud_data",
  "data_catalog",
  "data_lake",
  "data_lineage",
  "etl_pipeline_dag",
  "experiment_flask",
  "function_router",
  "guardrails",
  "historical_database",
  "human_review",
  "memory_database",
  "model_deployment",
  "model_registry",
  "model_training",
  "monitoring_dashboard",
  "news_document",
  "prompt_template",
  "robot_agent",
  "sandbox_executor",
  "schema_registry",
  "semantic_graph",
  "server_stack",
  "tool_call",
  "vector_database"
]

Required JSON shape:
{
  "title": "string",
  "subtitle": "string",
  "palette": "change-diff",
  "layout": {
    "type": "sections",
    "density": "compact"
  },
  "sections": [
    {
      "id": "string",
      "title": "string",
      "order": 1,
      "cards": [
        {
          "id": "reviewer",
          "title": "Review agent",
          "figure": "actor",
          "description": "Reads the frozen target and returns findings."
        },
        {
          "id": "facts",
          "title": "Required facts",
          "figure": "bullets",
          "bullets": ["agent ownership", "directed handoffs"]
        }
      ]
    }
  ],
  "edges": [
    {
      "from": "card id",
      "to": "card id",
      "kind": "primary | support | feedback | provenance",
      "label": "short relationship label"
    }
  ]
}

Error output shape:
{
  "error": {
    "code": "INSUFFICIENT_INPUT",
    "message": "Specific missing information needed to build the diagram."
  }
}

Self-check before final output:
- The output is valid JSON.
- Root `palette`, when present, is one of the four allowed names.
- Every card uses exactly one legal semantic or legacy form.
- Every `bullets` value is an array.
- No bullet has been split into characters.
- Cards, sections, and edges contain no presentation fields.
- Any legacy `iconId` is from the allowlist.
- Every edge endpoint exists.
- No edge targets `bullets`, `badge`, or `note`.
- Every decision has two distinct written outcomes.
- No edge contains `direction`.
- Support edges point from helper to thing helped.
- The diagram has at least 2 sections and at least 3 cards.
- The output contains no executable code.
```
