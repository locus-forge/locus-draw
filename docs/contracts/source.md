---
title: Source admission API
type: overview
status: active
updated: "2026-12-27T22:00:44Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=654"
description: "Defines source admission, validation and CommonMark consumers."
---

# Source admission API

Use `@locus-forge/locus-draw/source` when an application already holds diagram
data and needs to validate it before drawing. It accepts a JavaScript object
or its serialized JSON and produces a neutral input for the
[scene API](scene.md). This entry runs without filesystem access, network
requests, layout engines, renderer packages or a Locus Map installation.

For a new diagram script, start with [JavaScript authoring](../guides/javascript-authoring.md).
The following example shows the separate application integration API.

```js
import {
  DrawSourceError,
  parseDiagramSourceText,
  toDrawing,
  validateDiagramSource,
} from "@locus-forge/locus-draw/source";

const source = validateDiagramSource({
  schemaVersion: 1,
  id: "orders",
  title: "Record an order",
  profile: "c4-reference-v1",
  nodes: [
    { id: "api", label: "Orders API", details: "Validates the request." },
    { id: "store", label: "Orders", kind: "store" },
  ],
  relations: [{ id: "save", from: "api", to: "store", label: "Writes" }],
  layout: { mode: "grid", cells: { api: [0, 0], store: [0, 1] } },
});

const restored = parseDiagramSourceText(JSON.stringify(source));
const input = toDrawing(restored);
console.log(input.edges[0].from, input.edges[0].to);

try {
  validateDiagramSource({ ...source, relations: [{ ...source.relations[0], to: "missing" }] });
} catch (error) {
  if (!(error instanceof DrawSourceError)) throw error;
  console.log(error.diagnostics[0].code, error.diagnostics[0].path);
}
```

The example prints `api store` and `BROKEN_REFERENCE /relations/0/to`.
Keep `source` for details, citations and reading order. `toDrawing` validates
again, maps the visual fields to `DrawSceneInput` and preserves element IDs.
It creates no document or application state.

## Admission and diagnostics

- `validateDiagramSource(input)` copies JSON-compatible data without invoking
  accessors. It rejects cycles, unsupported fields, unsafe keys, non-finite
  numbers and broken references. The returned root is frozen. Nested
  collections remain mutable.
- `parseDiagramSourceText(text)` checks strict JSON, detects duplicate keys
  before admission and passes the result through the same validator.
  `SOURCE_JSON_LIMITS` sets limits of 2,000,000 characters, 100,000 values
  and a nesting depth of 32.
- `DrawSourceError.code` is `DRAW_SOURCE_FAILED`. Read `error.diagnostics`
  for specific codes, messages and JSON Pointer paths. Schema validation
  reports up to 100 issues, then adds `DIAGNOSTICS_OMITTED` if more occurred.

The required root fields are `schemaVersion: 1`, `id`, `title`, `profile`,
`nodes` and `layout`. The optional fields are `question`, `language`, `mainPath`,
`readingTree`, `relations`, `areas`, `page` and `accent`. Import the
`DiagramSource` type for the complete shape. Runtime validation checks
relationships between fields that the type alone cannot express.

| Data | Rules |
| --- | --- |
| IDs | Start with an ASCII letter or digit and use up to 128 letters, digits, dots, underscores, colons or hyphens. Use distinct IDs across nodes, relations, areas and notes. |
| Nodes | 1–500. Each needs `id` and `label`. Use plain text for the visible `body`, up to 240 characters. |
| Relations | Up to 2,000. Each needs `id`, `from` and `to`. Both endpoints must identify nodes. A visible label needs label or technology text. |
| Areas | Up to 64. Refer to member nodes by ID and to a parent area by its ID. |
| `mainPath` | An ordered list of at least two distinct existing node IDs. |
| `readingTree` | Supply `{ rootId, edgeIds }` in sibling reading order. Give each non-root node exactly one incoming parent edge and make every node reachable from the root. Omit the tree for a graph with cross-links. |

## Profiles and appearance

`REGISTERED_SOURCE_PRESENTATION_PROFILES` lists the accepted profiles.
Preserve the profile when rebuilding a saved diagram. `c4-reference-v1`
uses reference cards. The `c4-modern-v1` and `c4-modern-v2` profiles use
role-specific shapes. `editorial-v1` through `editorial-v5` support an
internal accent node, required in v1. `task-card-v1` accepts `outcome` text.

| Capability | Profiles |
| --- | --- |
| `supportsDecision` | Modern C4 and `editorial-v3` through `editorial-v5` |
| `supportsNodeAppearance` | Modern C4 and `editorial-v2` through `editorial-v5` |
| `supportsCardTone` | `editorial-v2` through `editorial-v5` and `task-card-v1` |
| `supportsCardWidthControl` | `c4-modern-v2`, `editorial-v4`, `editorial-v5` and `task-card-v1` |

For a node with appearance support, choose a canonical bundled `iconId`,
a `badge` of up to 24 Unicode code points or a compatible `shape`. Use
`card` for any role, `cylinder` for a store, `document` for an artifact and
`hexagon` for a decision or component. `cardSizesForProfile(profile)` lists
the supported size tiers. With width control, `node.width` accepts 240–640.
`layout.cardWidthPolicy.mode` accepts `tier` or `fit-title`. The latter
supports `maxWidth` and `hexagonMaxWidth` caps of 320–640.

## Layout and routing

Choose one layout mode. Every node must have an entry in a grid or explicit
layout.

| `layout.mode` | Fields |
| --- | --- |
| `auto` | Optional `direction` (`TB` or `LR`) and `hints` for rows, columns, lanes or relative placement |
| `grid` | `cells` keyed by node ID, each with a unique `[row, column]` pair of integers from 0 to 63. Optional `gap` contains two numbers from 24 to 240. |
| `explicit` | `positions` keyed by node ID, each with finite `x` and `y` coordinates between −100,000 and 100,000 |

`effectiveRelationShape(relation, routing)` uses the relation's `shape`,
then `layout.routing`, then `curved`. Other choices are `rounded`,
`straight` and `orthogonal`. A straight relation cannot specify waypoints.

Applications can wrap a fresh build in `buildWithDefaultRouting(source, build)`.
With no explicit global routing and at least one inherited shape, an eligible
failure can trigger one retry using `rounded` for inherited shapes. The wrapper
preserves explicit choices and returns `{ result, diagnostics }`. A successful
retry includes `DEFAULT_ROUTING_FALLBACK`. `canRetryDefaultRouting` exposes the
decision. A direct `buildScene` call performs a single attempt.

## Details and citations

Nodes and relations may carry `details`. Without a marker, the field accepts
1–4,000 characters in the bounded grammar of `parseRelationshipBody`, with
paragraphs, level-two headings, dash lists and fenced `text` or `sh` blocks.
Use `detailsFormat: "commonmark-v1"` with a nonempty body of up to 16,384
characters for full CommonMark. The validator preserves that body, including
line breaks, without loading a Markdown parser.

`sources` accepts 1–16 portable relative paths with optional `:line` or
`:start-end` suffixes. `citationDiagnostics` checks individual entries,
including positive, ordered line numbers up to 10,000,000. Applications
verify that the material at each path actually supports the claim.

The entry also exposes `copyJson`, `duplicateJsonKeys`, `isPlainText`,
`isMarkdownText`, `isPortablePath`, `isReservedKey` and `pointer`.
Locus Map's workflow generator serializes `isPlainText` and
`parseRelationshipBody` together. Keep that pair self-contained.

## CommonMark consumers

The separate `/markdown` entry returns detached `CommonMarkNode` and
`CommonMarkBody` data. It parses without rendering or fetching URLs.

```js
import { parseCommonMarkBody, commonMarkVisibleText } from "@locus-forge/locus-draw/markdown";

const result = parseCommonMarkBody("## Request\n\nRead **one** order.");
if (result.error !== null) throw new Error(result.error);
const visible = commonMarkVisibleText(result.nodes);
```

`parseCommonMarkBody(value)` returns `{ nodes, error }`. It uses
`commonmark@0.31.2` with `smart: false` and accepts empty text, tabs and
line breaks. A non-string, forbidden control characters or more than 16,384
characters produce a non-null error and an empty node list.
`commonMarkVisibleText(nodes)` uses spaces for soft breaks, newlines for
hard breaks and alt text for images. Preserve the original Markdown for
editing. Applications own HTML handling, links and asset policy.

## Checks

Run from the Draw checkout with the development dependencies installed.

```sh
npm run build
npm run typecheck
npx --no-install vitest run tests/source/source.test.ts tests/source/commonmark-source.test.ts tests/source/default-routing.test.ts
```

For an archive check, install the tarball in an empty ESM consumer with
`--ignore-scripts --omit=optional --omit=peer`. Copy `tests/installed/source/*`
into the consumer and run the commands below from there, with the development
TypeScript compiler on `PATH`.

```sh
node --loader ./cold-loader.mjs ./probe.mjs
tsc --strict --module NodeNext --moduleResolution NodeNext --target ES2022 --noEmit consumer.ts
```

The loader rejects imports from `dist/source` that escape that directory.
The probe checks installed exports, JSON round trips, visual projection,
diagnostic paths, citations and the serialized relationship parser.
