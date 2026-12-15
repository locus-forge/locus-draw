# Card profiles for legacy sources

- [Schema-v1 JSON](source-schema.md#root) requires an explicit `profile`, including for `c4-reference-v1`.
- [C4 PlantUML](plantuml-macros.md#diagram-statements) defaults to `c4-reference-v1` when `LM_Profile` is absent.
  To change it, call `LM_Profile("editorial-v5")` or select another profile after including `locus-map.puml`.

## Current profiles

| Use | Profile | What to check |
| --- | --- | --- |
| Standard C4 | `c4-reference-v1` | Centered role tag, title, technology and responsibility. People have a silhouette, stores a cylinder and boundaries a dashed outline. Normal cards are 264 units wide, wide cards 320. |
| Workflow or decision | `editorial-v5` | Lead with the action. Use a hexagon for a decision and a cylinder for a store. Title, body, metadata, edge label and badge use sizes 20, 16, 14, 15 and 13. A badge has its own row below the title. |
| Work item or backlog | `task-card-v1` | Keep the identifier (`tag`) and source status (`technology`) above the full title. Add a short summary and optional `outcome` below it. Use `compact` for 420-unit columns or `normal` for an 800-unit strip. |

Standard C4 uses localized role tags unless the source supplies one. It excludes decisions,
per-node appearance overrides, tone and custom widths. Keep built-in role symbols unless a
supported [icon, shape or badge](node-appearance.md) distinguishes sibling cards.
Use a declared legend for domain-specific line styles. `LM_LegendItem` samples a real element.
Enable `page.legend.cardAnatomy` when readers need a key to the card fields.

For `editorial-v5`, measure the longest title and body at the selected width.
Fixed widths are 320, 420 and 520 units. For a title that needs more room, JSON
supports [fit-title and per-node widths](source-schema.md#layout). Check `CARD_TITLE_WRAP`
for the affected columns and the extra space required. Explicit widths and the fit
policy have no macro equivalent. Canonical PlantUML printing refuses them and the
preview omits them.

## Existing sources

Preserve an explicit profile when reproducing a saved diagram. Changing it can move
cards, labels and arrow endpoints. The [schema](source-schema.md#nodes) lists which
fields each version accepts.

- `editorial-v1` requires an accent. Versions `editorial-v2` through `editorial-v4`
  use earlier sizing rules. Their `extra-wide` tier is 420 units.
- `c4-modern-v1` and `c4-modern-v2` use tinted roles and support appearance overrides.
  The second version puts the title first and combines role and technology below it.

Rebuild from the source and check the result before adopting a new profile.
