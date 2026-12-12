# Title-first editorial cards

Use this profile for workflows. A 20-unit title names the action. An ordinary component reserves no space for a role label or default glyph. Its canonical kind still participates in source validation. Authored technology appears in a 13-unit subline and responsibility in 14-unit body text. Decisions, artifacts, stores and external participants retain their explicit role cues.

Select `editorial-v4` as the JSON `profile` or use `LM_Profile("editorial-v4")` in C4 PlantUML. A badge moves below a title that needs more room (preserving legacy saved-bundle compatibility; `editorial-v5` always places badges on a dedicated row beneath the title). Use `size: "extra-wide"` (420 units instead of 320) when reasonable titles wrap—especially in horizontal (`LR`) trees—so cards stay shorter and fit more siblings per screen; keep orthogonal high-fan-out hubs at standard width if widening would exhaust side-port spacing. Decisions and stores center the icon and title together. External participants keep the person or system glyph and carry an explicit external label. Both font styles measure the authored text.

See the [profile selection](../presentation-profiles.md) and [icon selection guide](../icon-catalog.md).
