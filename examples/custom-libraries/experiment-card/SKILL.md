---
name: experiment-card-draw
description: "Compose ADR-015 structured ML experiment cards with 3-second idea headers, compact setup rows, exact vector formulas, and separated RMSE vs account planes."
---

# Experiment Card (Companion Skill for Locus Draw)

Use this skill together with `locus-draw`. This library encodes the ADR-015
visual experiment card contract using core domain-neutral primitives
(`divider`, `insetPanel`, `keyValueRow`, `segmentBar`); `locus-draw` remains
responsible for layout, arrow routing, export, and visual verification.

## Components and tokens

Run `npx --no-install locus-draw library show experiment-card --json` to inspect
exact resolved module paths and component props:

- Import tokens from `themes/research.mjs`: `RESEARCH_THEME` (and `STATUS_ALIASES`)
- Import card builder from `components/experimentCard.mjs`:
  - `experimentCard(scene, props)` at the local origin or `experimentCard(scene, x, y, props)` at a fixed position — returns a grouped `PlacedBlock` with
    `.withBindingTarget(frame)` and optional semantic HTML metadata (`id`,
    `breadcrumb`, `kindLabel`, `statusLabel`, `labelWidth`).
- Import data-driven comparison composite from `components/experimentComparison.mjs`:
  - `experimentComparison(scene, spec, options)` — builds ordered cards and
    directed lineage relations from one canonical spec, returning
    `{ block, cards, edges, details, validation, renderHtml, toHtml }`.

## ADR-015 visual contract

1. **3-second idea headline:** Put the tested hypothesis and action in `title`
   in plain language; keep the exact `experimentId` and optional `protocolPath`
   in the secondary monospace trace line.
2. **Equal-prominence statuses:** Render `development_candidate` (accepted),
   `no_candidate` (rejected), `economic_result_indeterminate` (indeterminate),
   `diagnostic` (`0-fit`), and `failed` at identical card scale and visibility.
   Never hide or shrink negative or indeterminate outcomes. Accepted
   `STATUS_ALIASES` are: `accepted` (`development_candidate`), `rejected`
   (`no_candidate`), `indeterminate` (`economic_result_indeterminate`),
   `0-fit` (`diagnostic`), `descriptive` (`diagnostic`), and `invalid` (`failed`).
3. **Structured setup:** Populate `setup` with `hypothesis`, `baseline`,
   `horizon`, and pre-registered `decisionRule`.
4. **Exact vector math:** Put target `y`, feature delta, model update, and
   metric definition in `math` so formulas render as exact monospace text
   rather than raster approximations.
5. **Strict plane separation (`₽ ≠ RMSE`):** Keep forecast accuracy metrics and
   block-stability `gate` segments in `forecast`, and keep after-cost account
   replay metrics plus data/event `caveat` flags in `account`. Never merge both
   planes into a single composite score or leaderboard rank.
6. **Interactive delivery & offline evidence:** Prefer `experimentComparison(scene, spec, options)`
   for 2-column grid or 1-column experiment lineages (use `diagram.flow` /
   `@locus-forge/locus-draw/graph-layout` for dense or non-planar lineages).
   Inline protocol Markdown (`protocolMarkdown` or `protocolRootDir` +
   `protocolPath`) into `details` so offline HTML reports stay self-contained,
   keep relative paths in `detail.sources` pills, and pass an optional pinned
   revision `protocolBaseUrl` (`http(s)://...`) only when clickable external
   links are desired.
