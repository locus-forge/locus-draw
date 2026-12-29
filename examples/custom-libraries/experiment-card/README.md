# ADR-015 Experiment Card Locus Draw Library Example

This self-contained example implements the **Locus Draw Library** (`schemaVersion: 1`)
contract for structured ML experiment review cards (ADR-015) without adding any
domain-specific schema fields to `@locus-forge/locus-draw` core:

- `library.json` — static manifest parsed by `locus-draw library list` and `locus-draw library show` without executing JavaScript.
- `SKILL.md` — thin companion domain rules enforcing the five ADR-015 blocks and strict `RMSE` vs account (`₽`) separation.
- `themes/research.mjs` — frozen `RESEARCH_THEME` palette, equal-prominence status tokens, and typography metrics.
- `components/experimentCard.mjs` — `experimentCard(scene, props)` at the local origin or `experimentCard(scene, x, y, props)` at a fixed position composed directly from core analytical primitives (`divider`, `insetPanel`, `keyValueRow`, `segmentBar`) and returning a bindable `PlacedBlock`.
- `components/experimentComparison.mjs` — `experimentComparison(scene, spec, options)` data-driven composite builder placing cards in a 2-column grid or single column, routing bound lineage edges with obstacle avoidance, evaluating optional `renderBounds` via `validateDiagram`, and deriving offline-ready HTML inspector `details` from one canonical spec.
- `examples/ablation-comparison.mjs` — runnable end-to-end ablation comparison built with `experimentComparison`, producing both an editable `.excalidraw` scene and a self-contained interactive HTML/SVG report with `layout: "split-right"` inspector.

## Run the ablation comparison example

From the repository root after `npm run build`:

```bash
# Write editable .excalidraw + interactive split-right HTML into examples/out/experiment-ablation/:
node examples/custom-libraries/experiment-card/examples/ablation-comparison.mjs examples/out/experiment-ablation

# Or write a single editable .excalidraw scene:
node examples/custom-libraries/experiment-card/examples/ablation-comparison.mjs examples/out/ablation-comparison.excalidraw

# Or write a single self-contained interactive HTML document:
node examples/custom-libraries/experiment-card/examples/ablation-comparison.mjs examples/out/ablation-comparison.html
```

## Wire into a project profile

Copy `locus.draw.example.json` to `.locus/locus.draw.json` (adjusting the relative
path for your repository). Once registered, the read-only CLI surfaces the
library manifest, theme exports, and component props automatically:

```bash
npx --no-install locus-draw settings
npx --no-install locus-draw library list
npx --no-install locus-draw library show experiment-card --json
```
