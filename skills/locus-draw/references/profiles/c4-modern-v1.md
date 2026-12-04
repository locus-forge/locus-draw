# Modern C4

Choose `c4-modern-v1` for a role-colored architecture diagram on warm paper. People have circular badges. Storage uses a cylinder, artifacts use a folded sheet, and decisions use a wide hexagon. A tinted area groups its declared members.

Set both choices on each relation. A solid `accent` relation has a 3.6-unit teal filled triangle. A dashed `muted` relation has a 1.7-unit slate open arrow. Parallel relations can carry different treatments. The `mainPath` field guides placement.

```plantuml
LM_Profile("c4-modern-v1")
Component(verify, "Verify quote")
LM_Decision(verify)
Component(report, "Quote report", $tags="artifact")
LM_Rel("publish", verify, report, "Checks pass", $tags="accent")
LM_Condition("publish", "The quote passed the quality checks.")
LM_Details("publish", "The quote passed the quality checks.")
```

The short relation label is visible on the canvas. The condition and details retain the full statement. Choose handwritten style to remeasure the text in Excalifont. See the [source, scene and PNG](../presentation-profiles.md#compare-the-same-diagram).
