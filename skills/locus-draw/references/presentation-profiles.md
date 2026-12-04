# Choose a card presentation

Use these profiles for schema-v1 JSON or C4 PlantUML with Draw's `LM_*` annotations.
Set JSON `profile` or call `LM_Profile("editorial-v3")` after including `locus-map.puml`.
The CLI applies these recipes with `build --mode legacy`. A new output directory receives an editable Excalidraw scene and a PNG. Select `--style default` for crisp lettering or `--style handwritten` for Excalifont.

| Reader's question | Choose | Visible cues |
| --- | --- | --- |
| What does each step do? | `editorial-v2` | Light cards, quiet borders, optional editorial emphasis |
| Which steps are decisions, stores or external participants? | [Editorial role cards](profiles/editorial-v3.md) | Role glyphs, a hexagonal decision, a cylinder for storage, labeled external cards |
| Which path is primary and which interactions support it? | [Modern C4](profiles/c4-modern-v1.md) | Role colors and badges, tinted boundaries, two authored connector weights and heads |
| Which specific tool, file or check should readers recognize? | [Per-node appearance](node-appearance.md) on any of these three profiles | An optional catalog icon, role-compatible outline or short badge |

## Compare the same diagram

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
