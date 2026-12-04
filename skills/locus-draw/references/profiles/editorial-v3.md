# Editorial role cards

Choose `editorial-v3` when roles must remain legible in a light editorial diagram. A glyph and role label sit above the name. Storage uses a cylinder. An artifact keeps its folded-page glyph inside a rectangular card. A decision uses a hexagon.

Declare a decision with JSON `kind: "decision"`, or annotate an internal PlantUML component:

```plantuml
LM_Profile("editorial-v3")
Component(verify, "Verify quote")
LM_Decision(verify)
```

An external role has an explicit label and a dashed border. Proposed claims also have a dashed border and carry a status label. Unknown claims have a dotted border. Use an author accent on one internal card, or a tone on individual cards. Use `size: "extra-wide"` for longer text.

See the [runnable comparison](../presentation-profiles.md#compare-the-same-diagram) and the [per-node fields](../node-appearance.md).
