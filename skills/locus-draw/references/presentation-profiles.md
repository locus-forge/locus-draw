# Choose a card presentation

Use these profiles for schema-v1 JSON or C4 PlantUML with Draw's `LM_*` annotations.
Set JSON `profile` or call `LM_Profile("editorial-v5")` after including `locus-map.puml`.
The CLI applies these recipes with `build --mode legacy`. A new output directory receives an editable Excalidraw scene and a PNG. Select `--style default` for crisp lettering or `--style handwritten` for Excalifont.

| Reader's question | Choose | Visible cues |
| --- | --- | --- |
| What is the system architecture (standard C4 overview)? | [Standard C4 cards (`c4-reference-v1`)](profiles/c4-reference-v1.md) (default) | Low-chroma C4 palette, localized `«…»` role tags, store cylinder, dashed boundaries, matching legend silhouettes |
| Which action comes next with balanced type and title-fit widths? | [Balanced title-first editorial (`editorial-v5`)](profiles/editorial-v5.md) | `20/16/14/15/13` type scale, fixed `320/420/520` tiers, balanced multi-line title wrapping, optional `fit-title` width policy |
| Which action comes next (legacy fixed 420 cap)? | [Title-first editorial (`editorial-v4`)](profiles/editorial-v4.md) | A verb-led title, optional metadata and explicit decision and object cues |
| What is each element responsible for (opt-in editorial/pastel C4)? | [Title-first C4 (`c4-modern-v2`)](profiles/c4-modern-v2.md) | Opt-in warm pastel roles, role glyph, `[Role: Tech]` subline, per-node appearance overrides |
| Which work items belong in a stream board or backlog? | `task-card-v1` | Identifier and status header, full wrapped title, summary, outcome rule, `compact` (`420`) or wide (`800`) column width, semantic `tone` accents |
| What does each step do? | `editorial-v2` | Light cards, quiet borders, optional editorial emphasis |
| Which steps are decisions, stores or external participants? | [Editorial role cards](profiles/editorial-v3.md) | Role glyphs, a hexagonal decision, a cylinder for storage, labeled external cards |
| Which path is primary and which interactions support it (opt-in editorial C4)? | [Modern C4 (`c4-modern-v1`)](profiles/c4-modern-v1.md) | Opt-in warm pastel C4 palette, role badges, tinted boundaries, two authored connector weights and heads |
| Which specific tool, file or check should readers recognize? | [Per-node appearance](node-appearance.md) on the profiles above | An optional catalog icon, role-compatible outline or short badge |

Leave `iconId` unset to use the profile’s built-in role glyph. Set it only for a literal match that distinguishes sibling nodes of the same role. Use only as many explicit catalog icons as clarify required distinctions, consistently across matching roles. Avoid busy multicolor icons inside decision hexagons and storage cylinders.

On `editorial-v5`, prefer schema-v1 JSON with `layout.cardWidthPolicy: { "mode": "fit-title" }` (default `560` cap, dense `512` cap, default `hexagonMaxWidth: 512`) or per-node `node.width` (`240..640`) when titles should stay on a single line across quantized modular steps `[320, 420, 480, 512, 560]`; any wrapped title still emits a single `CARD_TITLE_WRAP` summary with exact grid-width deltas. On `editorial-v2` through `editorial-v4`, prefer `size: "extra-wide"` (420 units instead of 320, about 30% wider; PlantUML `$tags="extra-wide"`) when reasonable titles wrap onto multiple lines—especially in horizontal (`LR`) trees or longer-word languages such as Russian. Keeping titles on one line makes each card shorter so more sibling nodes fit on one screen, without turning cards into wide banners. For an orthogonal hub with many exclusive outgoing edges on one side (for example 8 or more), keep the hub at standard width or split its ports so the shorter widened edge does not hit `PORT_CAPACITY_EXCEEDED`.

## Compare title-first cards

Open the two previews to compare the same checkout, build step and browser. The build step shows bracketed C4 metadata on the architecture card and just the authored technology on the editorial card.

| Profile | Source | Editable scene | Preview |
| --- | --- | --- | --- |
| `c4-modern-v2` | [PlantUML](../assets/examples/presentation-profiles/c4-modern-v2.puml) | [Excalidraw](../assets/examples/presentation-profiles/c4-modern-v2.excalidraw) | [PNG](../assets/examples/presentation-profiles/c4-modern-v2.png) |
| `editorial-v4` | [PlantUML](../assets/examples/presentation-profiles/editorial-v4.puml) | [Excalidraw](../assets/examples/presentation-profiles/editorial-v4.excalidraw) | [PNG](../assets/examples/presentation-profiles/editorial-v4.png) |

## Compare earlier profiles

Each example follows a market quote through verification to a report and an audit log. The two role profiles declare verification as a decision. The v2 examples use a component. The visible “Checks pass” relation carries the full condition in its details.

| Presentation | Source | Editable scene | Preview |
| --- | --- | --- | --- |
| Editorial v2 | [PlantUML](../assets/examples/presentation-profiles/editorial-v2.puml) | [Excalidraw](../assets/examples/presentation-profiles/editorial-v2.excalidraw) | [PNG](../assets/examples/presentation-profiles/editorial-v2.png) |
| Editorial role cards | [PlantUML](../assets/examples/presentation-profiles/editorial-v3.puml) | [Excalidraw](../assets/examples/presentation-profiles/editorial-v3.excalidraw) | [PNG](../assets/examples/presentation-profiles/editorial-v3.png) |
| Modern C4 | [PlantUML](../assets/examples/presentation-profiles/c4-modern-v1.puml) | [Excalidraw](../assets/examples/presentation-profiles/c4-modern-v1.excalidraw) | [PNG](../assets/examples/presentation-profiles/c4-modern-v1.png) |
| Per-node appearance on v2 | [PlantUML](../assets/examples/presentation-profiles/node-appearance.puml) | [Excalidraw](../assets/examples/presentation-profiles/node-appearance.excalidraw) | [PNG](../assets/examples/presentation-profiles/node-appearance.png) |

Run from a project with Draw installed. Set `CHROMIUM_PATH` to the Chrome or Chromium executable as described in [runtime setup](runtime.md).

```sh
npx --no-install locus-draw build --mode legacy --style default \
  --source node_modules/@locus-forge/locus-draw/skills/locus-draw/assets/examples/presentation-profiles/node-appearance.puml \
  --out-dir quote-review --chromium "$CHROMIUM_PATH"
```
