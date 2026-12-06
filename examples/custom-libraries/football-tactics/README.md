# Football Tactics Locus Draw Library Example

This self-contained example implements the canonical **Locus Draw Library** (`schemaVersion: 1`)
layout with zero runtime plugin framework:

- `library.json` — static manifest parsed by `locus-draw library list` and `locus-draw library show` without executing JavaScript.
- `SKILL.md` — thin companion domain rules for coding agents.
- `themes/pitch.mjs` — frozen `PITCH_THEME` palette and spacing tokens.
- `components/cards.mjs` — `drawPitch`, `playerCard`, and `fitCard`-measured `tacticNoteCard` returning `PlacedBlock` values with `.withBindingTarget(...)`.
- `components/connectors.mjs` — `passLink` bound tactical connectors (`pass`, `press`, `run`, `switch`).
- `packs/football/` — 16 monochrome `currentColor` SVG icons, 1 raster PNG club emblem (`team_crest.png`), and `manifest.json` (auto-wired into `locus-draw assets` and `AssetRegistry.fromConfig()` when the library is registered).
- `examples/pressing-433.mjs` — runnable end-to-end scene script.

## Run the 4-3-3 pressing example

From the repository root after `npm run build`:

```bash
# Write editable Excalidraw scene only:
node examples/custom-libraries/football-tactics/examples/pressing-433.mjs examples/out/433-pressing.excalidraw

# Export editable scene + PNG + diagnostics (requires local Chrome/Chromium):
CHROMIUM_PATH=/path/to/chrome node examples/custom-libraries/football-tactics/examples/pressing-433.mjs examples/out/433-pressing
```

## Wire into a project profile

Copy `locus.draw.example.json` to `.locus/locus.draw.json` (adjusting the relative
library path for your repository). Registering the library directory once surfaces
its rules, components, themes, and bundled `football` icon pack automatically:

```bash
npx --no-install locus-draw settings
npx --no-install locus-draw library list
npx --no-install locus-draw library show football-tactics --json
npx --no-install locus-draw assets packs
npx --no-install locus-draw assets --pack football list
npx --no-install locus-draw assets search "whistle" --pack football
```
