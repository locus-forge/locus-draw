# Bundled SVG icons

Draw loads individual SVG files from two icon packs. Each pack contains 64
icons.

| Pack | Contents | Files |
| --- | --- | --- |
| `core` | General-purpose icons for software, data, agents and workflows | [SVGs](core/svg/) · [JSON](core/manifest.json) · [CSV](core/manifest.csv) |
| `trading` | Markets, orders, portfolios and risk | [SVGs](trading/svg/) · [JSON](trading/manifest.json) · [CSV](trading/manifest.csv) |

`AssetRegistry.bundled()` opens `core`. Use `AssetRegistry.bundled("trading")`
for the trading pack. Draw places each icon from its own SVG. The JSON manifest
maps stable IDs to files and carries search labels and metadata. The CSV is the
tabular export of that catalog.

In a repository checkout, `catalog-review/` holds the visual review pages and
the data used to verify catalog changes. See [provenance and licensing](PROVENANCE.md)
for the bundled SVGs.
