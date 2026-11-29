---
title: Semantic redraw
type: guide
status: active
updated: "2026-11-23T23:12:59Z"
source_commit: "0249a0755469"
update_event: "cleanup"
context: "changes=XL files=116"
description: "Documents how to redraw an existing architecture and recover compatible input."
---

# Semantic Redraw (C4 / PlantUML / component maps)

Read this when the input is a C4, PlantUML, component map, or skill-chain source
that must become an **editable** Excalidraw architecture diagram.

Semantic redraw means: read the source, extract the **real architecture** it
describes (actors, boundaries, components, primary flow, durable state), and
redraw *that* as editable Excalidraw. It does **not** mean drawing a generic
"source -> redraw -> output" diagram about the conversion process itself. The
picture should look like the system, not like the pipeline that produced it.

If a weak or local model will draft the redraw, keep it in TypeScript but make
the TypeScript graph-shaped. It should create named blocks with
`layout.node(...)`, compose them with `layout.row(...)` / `layout.column(...)`,
wrap groups with `layout.section(...)`, and connect semantic names with
`layout.connect(...)`. The model should not hand-place every pixel or connect
children by numeric indexes.

## Method: derive the grouping first

The hard, valuable step is the logical grouping, not placing rectangles. Before
writing any layout code, read the source and fix three things:

1. **Boundaries → sections.** List the boundaries / systems the source defines
   (C4 `System_Boundary` / `Container_Boundary`, PlantUML packages, sub-graphs).
   Each becomes one `layout.section(...)`.
2. **Containers → cards.** List the containers inside each boundary (C4
   `Container`, components, services). Each becomes one `iconPanel`/`card`.
3. **Grouping axis.** Choose what orders the sections — lifecycle phases, layers,
   or owners — and keep it consistent. The example below groups by lifecycle
   phase (`Intent → Source truth → Delivery → Quality / ship`).

Only once the grouping is fixed do you place sections and draw the flow. Keep the
grouping honest: a section earns its size from the multiple cards inside it; a
lone surface (a single durable store, a single actor) is drawn as a bare node,
not wrapped in a stretched full-width container.

## Render the bundled skill-chain diagram

The built-in example groups the Locus skills by work phase and places durable
state and runtime surfaces in their own band. Each relationship keeps its
direction and crosses a phase boundary only when the source supports it.

```sh
npx --no-install locus-draw example architecture-semantic-redraw --out-dir out/skill-chain
```

## Weak/local TypeScript retry loop

For semantic redraws, the weak model's job is to write a small TypeScript graph
program, not raw Excalidraw JSON and not a coordinate canvas. Keep the source
restricted:

- Create cards with `layout.node(scene, { title, iconId, bullets })`.
- Compose groups with `layout.row({ ... })` and `layout.column({ ... })`.
- Wrap real groups with `layout.section(scene, { title, x, y, children: [group] })`.
- Connect named blocks with `layout.connect(scene, source.card, target.card, { label })`.
- Do not use numeric child indexes such as `source[0]` or `band[3]`.
- Do not invent icon ids. Unknown ids must fail so the model can fix them.
- Do not manually draw raw arrows through card bounds; use `layout.connect`.

Validation loop:

1. Extract the generated TypeScript source.
2. Run it with the package already installed.
3. Collect concise hard errors such as unknown icon id, missing named object,
   duplicate variable, or invalid relationship.
4. Feed those errors back to the model.
5. Retry from the TypeScript source.

`semantic-redraw-spec` remains a compatibility CLI for older data-only specs,
but it is not the preferred weak-model prompt format. Its ready-made prompt
template is the [compatibility prompt](#compatibility-prompt-for-semantic-redraw-spec)
below; copy it only when that JSON compatibility path is explicitly required.

When that JSON compatibility path is required, a card has two disjoint forms:

- Legacy: omit `figure`, choose an allowed `iconId`, and provide 1–3 bullets.
- Semantic: choose exactly one of `card | bullets | badge | actor | store |
  queue | decision | note`; do not provide an icon, coordinates, raw color, or
  style.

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

## When exact fidelity matters more than editing: SVG embed

If the reader needs the exact PlantUML rendering rather than an editable model,
render the source to SVG with your C4 tool, then embed that image and annotate
around it instead of redrawing it:

```ts
// scene.embedSvg(path, x, y, w, h) places the rendered source as one image.
scene.embedSvg("architecture.svg", 40, 118, 1180, 994);
scene.text(40, 24, "Architecture (rendered baseline)", { size: 28, width: 1180, align: "center" });
```

The embedded image is faithful but not structurally editable — use it for review
overlays, not when the reader needs to move boxes.

## Choosing between approaches

- **Semantic redraw** when the reader needs to edit or discuss the architecture
  shape; the output should resemble the source system, one section per boundary
  and one card per container.
- **SVG embed** when the reader needs exact PlantUML visual fidelity.
- **Restricted TypeScript graph code** when a weak/local model should draft the
  architecture: named `layout.node` cards, `layout.row`/`column` composition,
  `layout.section` boundaries, and `layout.connect` relationships.
- **`semantic-redraw-spec`** only for compatibility with older data-only specs.
- **`tree-spec`** (see [tree specifications](../guides/javascript-authoring.md#tree-layout-and-data-only-specs)) as a fallback for pure
  hierarchy/process data when a CLI JSON path is explicitly needed.
- **Mermaid bridge** (see [Mermaid drafts](api.md#mermaid-drafts)) only for small
  rough drafts whose graph shape can survive Mermaid's simpler layout model.

## Compatibility prompt for `semantic-redraw-spec`

Copy the text inside the block only when the JSON compatibility path is
explicitly required:

```text
Compatibility fallback prompt: use this only when the
`semantic-redraw-spec` JSON CLI path is explicitly required. For new weak/local
semantic redraw workflows, prefer restricted TypeScript graph code with
`layout.node(...)`, `layout.row(...)` / `layout.column(...)`,
`layout.section(...)`, and `layout.connect(...)`.

You generate a diagram source spec, not executable code.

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
