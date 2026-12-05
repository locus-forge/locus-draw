# Bundled SVG icons

Draw loads individual SVG files from four bundled icon packs (268 icons total).

| Pack | Count | Contents | Files |
| --- | --- | --- | --- |
| `core` | 76 | AI agents, data pipelines, and 24-unit architecture outlines | [SVGs](core/svg/) · [JSON](core/manifest.json) · [CSV](core/manifest.csv) |
| `trading` | 64 | Markets, order books, positions, derivatives, and risk | [SVGs](trading/svg/) · [JSON](trading/manifest.json) · [CSV](trading/manifest.csv) |
| `general` | 64 | Monochrome `currentColor` icons for people, study, processes, decisions, time, and status | [SVGs](general/svg/) · [JSON](general/manifest.json) · [CSV](general/manifest.csv) |
| `tech` | 64 | Monochrome `currentColor` icons for hardware, OS, data structures, algorithms, cloud, and devtools | [SVGs](tech/svg/) · [JSON](tech/manifest.json) · [CSV](tech/manifest.csv) |

`AssetRegistry.bundled()` opens `core`. Pass `"trading"`, `"general"`, or `"tech"`
to open the other bundled packs. Draw places each icon from its own SVG; any
bundled SVG using `currentColor` (all `arch_*`, `general`, and `tech` icons)
supports monochrome ink tinting. The JSON manifest maps stable IDs to files and
carries search labels and metadata. The CSV is the tabular export of that catalog.

In a repository checkout, `catalog-review/` holds the visual review pages and
the data used to verify catalog changes. See [provenance and licensing](PROVENANCE.md)
for the bundled SVGs, and `examples/custom-libraries/` for optional external packs
(`science`, `humanities`, `football`) loaded through `assetPacks`.
