# Balanced title-first editorial cards (`editorial-v5`)

Use `editorial-v5` for modern multi-card editorial and Cyrillic diagrams. It preserves the title-first structure of [`editorial-v4`](editorial-v4.md) while improving hierarchy, non-ASCII typography accuracy, height headroom, and declarative card sizing.

## Visual scale and typography

- **Type sizes & spacing**: `20` for the title (`nameSize`), `16` for body text (`responsibilitySize`, with an `8`-unit vertical gap before body text), `14` for `[Type: technology]` / technology metadata (`typeSize`, `technologySize`), `15` for relation labels (`edge:label`), `13` for tags and badges (`tagSize`), and `20` for icons and role glyphs (`glyphSize`).
- **Non-ASCII Helvetica metrics**: Accurate typography advances apply for `₽`, `—`, `–`, `«`, `»`, `№`, `…`, `→`, `\u00A0`, `−`, `×`, `≠`, and `•` (`U+2022`) without altering saved `editorial-v2` through `editorial-v4` geometry.
- **Concise card `body` bullet lines**: Prefix concise multi-line card bullets with the Unicode bullet `• ` (`U+2022`), separated by `\n`. Wrapping keeps `• ` attached to the start of its first word whenever the card width fits `• ` plus at least the first grapheme, while preserving literal source text without synthetic indentation. Markdown list prefixes (`- `, `* `, `+ `, `1. `) remain refused in plain-text fields; place richer Markdown lists in `details`.
- **Fixed size tiers**: `normal` = `320`, `wide` = `420` (resolving the `wide === 320` alias from earlier profiles), `extra-wide` = `520`, and `maxHeight: 1200` on every tier (`minHeight: 96`).
- **Automatic multi-line title balancing**: Titles without explicit author newlines that still wrap onto two or more lines are balanced symmetrically via `balanceSingleParagraph` so trailing orphan words do not strand onto an extra line.
- **Predictable badge alignment and unfolded artifact default**: When `badge` is set, it sits on a dedicated row directly beneath the title so equal-width sibling cards align cleanly. Default `kind: "artifact"` nodes draw clean unfolded rectangles; opt into a dog-ear corner with `shape: "document"`, matching the document silhouette in legends.
- **Legend silhouettes and Card Anatomy**: `page.legend` renders real matching node silhouettes (`cylinder`, `hexagon`, `document`, dashed frames) and supports an opt-in `cardAnatomy` reading block (`$cardAnatomy="true"` in `LM_Legend`).

## Quantized width policy (`fit-title`) and per-node widths

Select `editorial-v5` in JSON (`"profile": "editorial-v5"`) or C4 PlantUML (`LM_Profile("editorial-v5")`). For declarative width sizing in schema-v1 JSON, set `layout.cardWidthPolicy` and optional `node.width`:

- **`layout.cardWidthPolicy`**: `{ "mode": "tier" }` (fixed `320`/`420`/`520` tiers, default) or `{ "mode": "fit-title", "maxWidth"?: 320..640, "hexagonMaxWidth"?: 320..640 }`. In `fit-title` mode, each single-line title (accounting for icons, folded document or decision hexagon insets, and explicit newlines, without stretching the card for single-line badges) quantizes upward through `[320, 420, 480, 512, 560]` up to `maxWidth` (default `560`; dense views commonly choose `512`). Decision hexagons default to `hexagonMaxWidth: 512` (override explicitly, for example `420`, for narrower gates).
- **`node.width` (`240..640`)**: Explicit per-node width in scene units (compiled to `layout.presentation.nodeWidths`). Resolution priority is caller-supplied width -> `nodeWidths[id]` -> `cardWidthPolicy` -> `nodeSizes` tier.
- **Aggregated wrap diagnostic (`CARD_TITLE_WRAP`)**: When titles still wrap past their policy cap or tier, or wrap onto 3 or more lines, Draw emits at most one `CARD_TITLE_WRAP` warning listing affected node IDs, required single-line widths, active hexagon caps, affected grid columns, and exact total grid width increase.
- **JSON-only representation**: Because `layout.cardWidthPolicy` and `node.width` have no `LM_*` PlantUML macro equivalents, `printPlantumlSource` refuses sources declaring them with `TEXT_NOT_REPRESENTABLE`, while `printPlantumlPreview` omits them.

See [the profile comparison](../presentation-profiles.md), [the source schema](../source-schema.md), and [the icon selection guide](../icon-catalog.md).
