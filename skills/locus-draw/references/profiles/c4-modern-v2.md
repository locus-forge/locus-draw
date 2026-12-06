# Title-first C4 cards (opt-in editorial C4)

Use `c4-modern-v2` as an explicit opt-in editorial/pastel C4 variant when warmer tinted roles, editable role glyphs, or per-node appearance overrides (`icon`, `shape`, `badge`) are wanted; prefer [standard `c4-reference-v1`](c4-reference-v1.md) as the default for standard C4 architecture overviews. A 21-unit editable role glyph sits beside the 24-unit title. The next row combines role and technology in 14-unit brackets, for example `[Component: Node.js]`. A component without technology reads `[Component]`. The 16-unit responsibility uses the full content width.

Select `c4-modern-v2` explicitly as the JSON `profile` or use `LM_Profile("c4-modern-v2")` in C4 PlantUML. A badge sits inline when the header allows or moves below a title that needs more room (retaining legacy saved-bundle compatibility; `editorial-v5` uses a fixed row beneath the title). Decisions and stores center the icon and title together. External participants keep the person or system glyph and carry an explicit external label. Both font styles measure the authored text.

The specimen follows a checkout through a local build to a browser preview. The checkout and browser use literal catalog icons. The build step uses the profile default. [PlantUML](../../assets/examples/presentation-profiles/c4-modern-v2.puml) · [Editable scene](../../assets/examples/presentation-profiles/c4-modern-v2.excalidraw) · [PNG](../../assets/examples/presentation-profiles/c4-modern-v2.png)

See the [profile comparison](../presentation-profiles.md) and [icon selection guide](../icon-catalog.md).
