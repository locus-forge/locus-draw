# Standard C4 cards (`c4-reference-v1`)

Use `c4-reference-v1` as the default profile for standard C4 context, container, and component architecture overviews. Omitting `"profile"` in schema-v1 JSON or `LM_Profile(...)` in C4 PlantUML selects it automatically, or you can specify `"profile": "c4-reference-v1"` / `LM_Profile("c4-reference-v1")` explicitly.

- **Palette and silhouettes**: white `#ffffff` page background with low-chroma C4 role palettes (blue/indigo `person`, `system`, `container`, and `component` cards, a warm cream `cylinder` cap for `store`, and neutral slate `external` cards) plus dashed area boundaries and `1.4`-unit connectors.
- **Canonical Person silhouette**: `kind: "person"` renders a centered head-and-shoulders silhouette (`36`-unit glyph with `8`-unit vertical clearance) above the centered stereotype tag and title, keeping `size: "normal"` (`264`-unit) cards free of glyph/text overlaps across Latin and Cyrillic titles (`maxHeight: 288`).
- **Typography and sizes**: `264`-unit standard cards (`size: "wide"` widens to `320`, `minHeight: 112`, `maxHeight: 248` for cards and `288` for person cards) with a `20`-unit label, `12`-unit `«…»` stereotype tag, `14`-unit technology subline, and `15`-unit description.
- **Localized C4 stereotypes**: when a node omits an authored `tag`, source compilation derives localized `«…»` C4 role tags — English `«person»`, `«software system»`, `«container»`, `«component»`, `«data store»`, and `«artifact»` by default, or localized Russian stereotypes (with external variants) when `language` is `"ru"` — while preserving explicitly authored `tag` values, canonical English `technical.type` values, and saved scene text.
- **Legend silhouettes and Card Anatomy**: `page.legend` draws real matching silhouettes in legend keys (including the centered `person` head-and-shoulders swatch, `store` cylinders, neutral slate external frames, dashed proposed frames, and dashed boundaries) so `Person` and `Software System` stay visually distinct in both auto and declared legends. It also supports an opt-in `cardAnatomy` key (`$cardAnatomy="true"` in `LM_Legend`) reflecting `c4-reference-v1`'s top-down slot order (`«role»` → `Title` → `[Technology]` → `Essence`).
- **Scope limits**: standard `c4-reference-v1` does not admit `decision` nodes, per-node appearance (`icon`, `shape`, `badge`), editorial `tone`, `size: "extra-wide"`, explicit `node.width`, or `layout.cardWidthPolicy`. Switch to [`editorial-v5`](editorial-v5.md) for decision/workflow authoring, or opt into [`c4-modern-v2`](c4-modern-v2.md) only when you specifically want the warm pastel editorial C4 variant with `[Role: Tech]` rows and appearance overrides.

## Complete reference example

This overview exercises all seven canonical C4 entities (`Person`, `Software System`, `Container`, `Component`, `Data Store`, `External System`, and `System Boundary`) alongside a full silhouette legend and `cardAnatomy` key.

[Source](../../assets/examples/presentation-profiles/c4-reference-v1.puml) · [Excalidraw scene](../../assets/examples/presentation-profiles/c4-reference-v1.excalidraw)

![Standard C4 reference example](../../assets/examples/presentation-profiles/c4-reference-v1.png)
