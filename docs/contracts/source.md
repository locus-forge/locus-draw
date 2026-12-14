---
title: Source admission API
type: overview
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Defines source admission, validation and CommonMark consumers."
---

# Source admission API

`@locus-forge/locus-draw/source` owns the existing schema-v1 diagram source and
its C4-PlantUML subset. It parses, validates, prints, and reports source locations.
It performs no filesystem or network I/O and imports no Map, rendering, layout,
or optional engine runtime. Recognized includes are declarations only; neither
their targets nor preprocessor expressions are evaluated.

A JSON source can declare `readingTree: { rootId, edgeIds }` for interactive
consumers, or `layout.cardWidthPolicy` / `node.width` (`240..640`) for title-first
profiles. For `readingTree`, list the existing parent relation IDs in sibling reading
order; each non-root node must have one parent and every node must be reachable
from the root. Omit it for a graph with additional relations.
The editable drawing uses its declared layout. Canonical PlantUML source
printing refuses a reading tree, `cardWidthPolicy`, `node.width`, or object
`page.legend.cardAnatomy` with `TEXT_NOT_REPRESENTABLE` because the macro
subset cannot express them (`printPlantumlPreview` omits them).

```ts
import {
  parsePlantumlSource,
  printPlantumlSource,
  validateDiagramSource,
  DrawSourceError,
} from '@locus-forge/locus-draw/source';

try {
  const { source, diagnostics, locations } = parsePlantumlSource(text, {
    sourcePath: 'diagram.puml',
  });
  const printed = printPlantumlSource(source);
  // source is Readonly<DiagramSource>; diagnostics retain warnings.
} catch (error) {
  if (!(error instanceof DrawSourceError)) throw error;
  // error.code is DRAW_SOURCE_FAILED; error.diagnostics retains codes and paths.
}
```

- `parseDiagramSourceText(unknown)` admits strict JSON, including duplicate-key
  detection. `validateDiagramSource(unknown)` admits in-memory input without
  invoking accessors. Both return a copied source with a frozen root; nested
  collections remain mutable. TypeScript types describe admitted data, while
  runtime validation enforces limits, cross-references, and profile rules.
- `parsePlantumlSource(unknown, { sourcePath? })` returns `source`, `diagnostics`,
  and a JSON-pointer `locations` catalog. Errors and warnings preserve their
  codes, messages, source paths, lines, and columns. The default path is `<input>`.
- `printPlantumlSource(unknown)` validates before printing canonical text. It
  refuses unrepresentable aliases or statement whitespace. Defaults, explicit
  ordering, notes, areas, citations, and legend modes retain their existing
  round-trip meaning; formatting and comments are not preserved.
- `locatePlantumlDiagnostics(diagnostics, locations, sourcePath)` adds locations
  to downstream diagnostic paths, using the nearest known parent path.

`printPlantumlPreview(source)` exports a PlantUML-compatible graph without details.
Use it for a real PlantUML preview of a source with raw CommonMark; use canonical
`printPlantumlSource` for lossless source meaning. The CLI `preview` command also
supplies the stub; see [runtime commands](../../skills/locus-draw/references/legacy/build-and-preview.md).

CommonMark lives in the separate `@locus-forge/locus-draw/markdown` entry. Source
admission checks a `detailsFormat: "commonmark-v1"` body without loading that
library. Unmarked details remain legacy. See the
[language contract](../../skills/locus-draw/references/legacy/plantuml-macros.md) for raw containers
and the [schema](../../skills/locus-draw/references/legacy/source-schema.md) for limits.

The entry also exports `citationDiagnostics`, `parseRelationshipBody`, and the
shared JSON/text/path hygiene primitives (`copyJson`, `duplicateJsonKeys`,
`isPlainText`, `isPortablePath`, `isReservedKey`, `pointer`, `SOURCE_JSON_LIMITS`).
Map uses these same functions for its canonical-model admission. Its workflow
generator serializes `isPlainText` and `parseRelationshipBody` together from the
installed ESM functions; keep that pair self-contained. Map-specific URL,
asset-namespace, document, and archive policies remain in Map.

`C4_REFERENCE_PROFILE`, `C4_MODERN_PROFILE`, `EDITORIAL_PROFILE` (v1), `EDITORIAL_V2_PROFILE`, `EDITORIAL_V3_PROFILE`, `EDITORIAL_V4_PROFILE`, `EDITORIAL_V5_PROFILE`, and
`REGISTERED_SOURCE_PRESENTATION_PROFILES` describe the admitted source profiles;
they do not promise that a downstream compiler is installed. Map retains
`compileDiagramSource`, its model and chain contracts, and adapters that translate
`DrawSourceError` into the existing `MapAuthoringError` contract.
`isEditorialPresentationProfile(value)` recognizes the editorial markers
for their shared source policy. Fresh editorial diagrams should explicitly select
`editorial-v5` (or `editorial-v4` / `editorial-v2`); opening a saved v1 scene preserves its original template. Select `editorial-v3` for measured role headers, storage and decision silhouettes, and dashed external cards.
`supportsNodeAppearance(profile)` identifies the profiles that accept
[per-node icon, shape and badge fields](../../skills/locus-draw/references/legacy/node-appearance.md).
`supportsCardWidthControl(profile)` identifies the title-first profiles (`c4-modern-v2`, `editorial-v4`, `editorial-v5`) and `task-card-v1` that admit `cardWidthPolicy` and `node.width` (`240..640`).
`supportsCardTone(profile)` identifies profiles (`editorial-v2` through `editorial-v5` and `task-card-v1`) that admit semantic card tones.
`supportsDecision(profile)` identifies profiles that accept a schema-v1 decision.
`hasEditorialCardOptions(profile)` identifies profiles that accept tones and extra-wide cards.

This extraction itself added no grammar or shape behavior. Later work added
relation shapes: a source selects `orthogonal`, `rounded`, `straight` or `curved`
globally with `LM_LineShape` (JSON `layout.routing`) and per relation with
`LM_Shape`. Without a choice, a fresh build starts curved and falls back to
orthogonal with a warning. See [the layout reference](../../skills/locus-draw/references/legacy/layout.md).
`toDrawing(source)` validates and projects a source into the neutral `DrawSceneInput`;
rendering and inspection are supplied by the [shared scene API](scene.md). It creates no Map model or chain.

## CommonMark consumers

The separate `/markdown` entry exports its own `CommonMarkNode` and
`CommonMarkBody` types, without exposing the dependency's node objects:

```js
import { parseCommonMarkBody, commonMarkVisibleText } from '@locus-forge/locus-draw/markdown';

const result = parseCommonMarkBody('## Request\n\nRead **one** order.');
if (result.error !== null) throw new Error(result.error);
const visible = commonMarkVisibleText(result.nodes);
```

`parseCommonMarkBody(value)` returns `{nodes, error}`. It uses `commonmark@0.31.2`
with `smart: false`, accepts empty text, tabs and line breaks, and refuses a
non-string, forbidden controls or more than 16,384 characters with a non-null
error and an empty node list. The source schema separately requires nonempty
`details` and applies its own text hygiene. `commonMarkVisibleText(nodes)` extracts
text from the detached AST, using spaces for soft breaks, newlines for hard breaks
and accessible image alt text; the AST never replaces the saved Markdown body.
CommonMark includes headings, nested lists, emphasis, links, images, code and
literal HTML nodes; no GFM extensions are added.

This API parses text and performs no rendering or URL fetch. Map renders the AST
as safe React elements, displays raw HTML literally and never executes code.
Its existing HTTPS URL guard applies to active links and images; a Markdown image
does not automatically become a portable bundle asset. An unmarked saved body
retains legacy interpretation. Research-packet/fromPacket admission stays legacy
and does not accept the new marker.

## Checks

Run `npm run build`, `npm run typecheck`, and `npx vitest run tests/source/source.test.ts`.
For a clean tarball consumer, install `npm pack` output into a new directory with
`--ignore-scripts --omit=optional --omit=peer`, copy `tests/installed/source/*` into
that directory, and run:

```sh
node --loader ./cold-loader.mjs ./probe.mjs
# Use the development checkout's TypeScript executable with cwd at the consumer:
tsc --strict --module NodeNext --moduleResolution NodeNext --target ES2022 --noEmit consumer.ts
```

The loader rejects any source import outside `dist/source`. The probe checks
installed exports, round trips, diagnostic positions, non-executable includes,
and the serialized relationship grammar without a Map checkout or engine peers.
The consumer's `package.json` must declare `"type": "module"`.
