# Football Tactics User Library Example

This self-contained example demonstrates all three layers of Locus Draw's
lightweight extensibility model without any runtime plugin framework:

1. **Custom asset pack (`pack/`)** — 16 monochrome `currentColor` SVG icons in
   `pack/svg/`, 1 raster PNG club emblem (`pack/team_crest.png`), and a
   lightweight `pack/manifest.json`.
2. **Plain JS card helpers (`cards.mjs`)** — `drawPitch`, `playerCard`,
   `tacticNoteCard`, and `passLink` returning `PlacedBlock` objects with
   `.withBindingTarget(...)` so Draw's native routing and binding work directly.
3. **Configuration + thin companion skill (`locus.draw.example.json`, `SKILL.md`)** —
   wires `assetPacks` and `libraries` into `.locus/locus.draw.json` and teaches
   coding agents domain conventions without conflicting with `locus-draw`.

## Run the 4-3-3 pressing example

From the repository root after `npm run build`:

```bash
# Write editable Excalidraw scene only:
node examples/custom-libraries/football-tactics/build-433-pressing.mjs examples/out/433-pressing.excalidraw

# Export editable scene + PNG + diagnostics (requires local Chrome/Chromium):
CHROMIUM_PATH=/path/to/chrome node examples/custom-libraries/football-tactics/build-433-pressing.mjs examples/out/433-pressing
```

## Wire into a project profile

Copy `locus.draw.example.json` to `.locus/locus.draw.json` (adjusting relative
paths for your repository), then verify discovery:

```bash
npx --no-install locus-draw settings
npx --no-install locus-draw assets packs
npx --no-install locus-draw assets --pack football list
npx --no-install locus-draw assets search "whistle" --pack football
```
