# Change one card

Use any combination of these optional schema-v1 node fields with `editorial-v2` through `editorial-v4`, or either modern C4 profile. Each omitted field inherits its profile treatment.

Leave `iconId` unset to use the profile’s built-in role glyph. Set it only for a literal match that distinguishes sibling nodes of the same role. Use at most three to five explicit catalog icons per view. Avoid busy multicolor icons inside decision hexagons and storage cylinders.

| Field | PlantUML annotation | Accepted values |
| --- | --- | --- |
| `iconId` | `LM_Icon(id, "canonical-id")` | An exact ID from the [bundled catalog](icon-catalog.md). The SVG occupies the card's grouped icon slot. |
| `shape` | `LM_NodeShape(id, "shape")` | `card` on any node, `cylinder` on a store, `document` on an artifact, `hexagon` on a decision or component |
| `badge` | `LM_Badge(id, "text")` | One trimmed line of plain text, 1–24 characters. The header reserves space for it and moves it to its own row when needed. Shorten the badge or widen the card if Draw reports `CARD_TEXT_OVERFLOW`. |

```json
{
  "id": "checkout",
  "kind": "component",
  "label": "Git checkout",
  "iconId": "arch_git_repository_03-08"
}
```

The component keeps its semantic kind. Its icon, badge, and outline move with the card, and arrows bind to its rectangular frame. The title-first profiles combine visible role and technology in one metadata row. Authored tags and claims have separate rows. Use the relation annotation `LM_Shape` for connector routing.

The compiler emits the authored fields under `layout.presentation.nodeAppearance.checkout`. A standalone Excalidraw export embeds each selected SVG once per ink variant. Monoline keys append a lowercase six-digit ink to `draw-icon:v1:<canonical-id>`. See the [working example](../assets/examples/presentation-profiles/node-appearance.puml).
