---
name: football-tactics-draw
description: "Compose editable football tactics diagrams (formations, pressing traps, build-up phases) using the local football asset pack and cards.mjs helpers on top of Locus Draw."
---

# Football Tactics (Companion Skill for Locus Draw)

Use this skill together with `locus-draw`. This skill supplies domain icons,
pitch/player primitives, and tactical color conventions; `locus-draw` remains
responsible for layout, arrow routing, export, and visual verification.

## Assets and helpers

Check `npx --no-install locus-draw settings` to confirm the `football` pack and
`football-tactics` library paths, or load them directly:

- Inspect icons: `npx --no-install locus-draw assets --pack football list --limit 16 --offset 0`
- Search icons: `npx --no-install locus-draw assets search "whistle" --pack football`
- Import helpers from `cards.mjs`:
  - `drawPitch(scene, x, y, w, h, options)` — pitch markings, optional pressing zone, `goal_net` and `corner_flag` SVGs, and `team_crest` PNG badge.
  - `playerCard(scene, x, y, { number, name, role, team, icon, hasBall, isCaptain, registry })` — tinted `player_jersey` / `goalkeeper_gloves` card with optional `football_ball` or `captain_armband` badge returning `PlacedBlock` with `.withBindingTarget(frame)`.
  - `tacticNoteCard(scene, x, y, { title, bullets, icon, accentColor, registry })` — sidebar coaching note card.
  - `passLink(scene, source, target, { kind, from, to, label })` — bound connector (`pass`, `press`, `run`, `switch`).

## Visual conventions

1. Keep attacking direction explicit in the pitch subtitle (default: left to right).
2. Color home players in royal blue (`team: "home"`), opponents in red (`team: "away"`), pressing movements as dashed amber (`kind: "press"`), and off-ball cover runs as dashed green (`kind: "run"`).
3. Use `goalkeeper_gloves` for goalkeepers, `player_jersey` for outfield players, and `hasBall: true` (`football_ball`) for the ball carrier.
4. Place coaching notes in a right-hand sidebar (`tacticNoteCard`) rather than over pitch lanes.
5. Finish with `assertNativeBindings(scene.elements)` and export via `locus-draw`'s `scene.export(outDir)` for visual inspection.
