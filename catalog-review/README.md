# Asset catalog review

Use this directory to inspect all icons and verify changes to the bundled
catalog. The [SVG packs used by Draw](../assets/README.md) live under `assets/`.

| Review | Core | Trading |
| --- | --- | --- |
| Original 64 icons per pack, with one SVG and its label per card | [Open HTML](assets/v1/core/index.html) | [Open HTML](assets/v1/trading/index.html) |
| Captured contact sheet from the recorded review | [PNG](assets/v1/core/contact-sheet.png) | [PNG](assets/v1/trading/contact-sheet.png) |

- `assets/v1/baseline/` stores the frozen v1 manifests. The catalog generator
  checks today’s legacy fields against those records to catch compatibility drift.
- `assets/v1/descriptor-evidence.json` records where the English and Russian
  labels and search terms came from. English records ground the current labels.
  The original bilingual evidence stays with the historic review.
- `assets/v1/visual-provenance.json` records the capture environment and review
  result for the two PNGs. Test current HTML against the manifest IDs, English labels and SVG paths. The PNGs document the earlier review only.

Run `npm run assets:check` from the repository root to check generated manifests
and contact sheets. After an intentional catalog change, `npm run assets:generate`
rebuilds the manifests and the HTML review pages. The historical PNGs are
separate captures. npm ships the SVG packs under `assets/`.

The [architecture contact sheet](assets/v1/architecture/index.html) shows the twelve additive core outlines. The original recorded captures cover the first 128 icons.
