# Change one card

Use any combination of these optional schema-v1 node fields with `editorial-v2`, `editorial-v3` or `c4-modern-v1`. Each omitted field inherits its profile treatment.

| Field | PlantUML annotation | Accepted values |
| --- | --- | --- |
| `iconId` | `LM_Icon(id, "canonical-id")` | An exact ID from the [bundled catalog](icon-catalog.md). The SVG occupies the card's grouped icon slot. |
| `shape` | `LM_NodeShape(id, "shape")` | `card` on any node, `cylinder` on a store, `document` on an artifact, `hexagon` on a decision or component |
| `badge` | `LM_Badge(id, "text")` | One trimmed line of plain text, 1–24 characters. The header reserves space for it and moves it to its own row when needed. Shorten the badge or widen the card if Draw reports `CARD_TEXT_OVERFLOW`. |

```json
{
  "id": "verify",
  "kind": "component",
  "label": "Verify quote",
  "iconId": "data_data_quality_check_02-11",
  "shape": "hexagon",
  "badge": "quality check"
}
```

The component keeps its semantic kind. Its icon, badge, and outline move with the card, and arrows bind to its rectangular frame. An authored tag, technology and claim each retain their own text tier. Use the relation annotation `LM_Shape` for connector routing.

The compiler emits the authored fields under `layout.presentation.nodeAppearance.verify`. A standalone Excalidraw export embeds each selected SVG once, keyed by `draw-icon:v1:<canonical-id>`. See the [working example](../assets/examples/presentation-profiles/node-appearance.puml).
