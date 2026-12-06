---
name: football-tactics-draw
description: "Compose editable football tactics diagrams (formations, pressing traps, build-up phases) using the football-tactics Locus Draw Library."
---

# Football Tactics (Companion Skill for Locus Draw)

Use this skill together with `locus-draw`. This library supplies domain icons,
pitch/player primitives, theme tokens, and tactical color conventions; `locus-draw`
remains responsible for layout, arrow routing, export, and visual verification.

## Assets and helpers

Run `npx --no-install locus-draw library show football-tactics --json` to inspect
exact resolved module paths, theme exports, and bundled packs:

- Inspect icons: `npx --no-install locus-draw assets --pack football list --limit 16 --offset 0`
- Search icons: `npx --no-install locus-draw assets search "whistle" --pack football`
- Import tokens from `themes/pitch.mjs`: `PITCH_THEME`
- Import cards from `components/cards.mjs`:
  - `drawPitch(scene, x, y, w, h, options)` — pitch markings, optional pressing zone, `goal_net` and `corner_flag` SVGs, and `team_crest` PNG badge.
  - `playerCard(scene, x, y, { number, name, role, team, icon, hasBall, isCaptain, registry })` — tinted `player_jersey` / `goalkeeper_gloves` card with optional `football_ball` or `captain_armband` badge returning `PlacedBlock` with `.withBindingTarget(frame)`.
  - `tacticNoteCard(scene, x, y, { title, bullets, icon, accentColor, registry })` — measured sidebar coaching note card built on `fitCard`.
- Import connectors from `components/connectors.mjs`:
  - `passLink(scene, source, target, { kind, from, to, label })` — bound connector (`pass`, `press`, `run`, `switch`).

## Visual conventions

1. Keep attacking direction explicit in the pitch subtitle (default: left to right).
2. Color home players in royal blue (`team: "home"`), opponents in red (`team: "away"`), pressing movements as dashed amber (`kind: "press"`), and off-ball cover runs as dashed green (`kind: "run"`).
3. Use `goalkeeper_gloves` for goalkeepers, `player_jersey` for outfield players, and `hasBall: true` (`football_ball`) for the ball carrier.
4. Place coaching notes in a right-hand sidebar (`tacticNoteCard`) stacked via `prev.bounds.bottom + 18` rather than hardcoded vertical offsets.
5. Finish with `assertNativeBindings(scene.elements)` and export via `locus-draw`'s `scene.export(outDir)` for visual inspection.
