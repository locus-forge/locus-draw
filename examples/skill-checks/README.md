# Locus Draw examples and skill checks

Open the [diagram type catalog](../../docs/catalog/README.md)
to find the runnable PlantUML and JavaScript sources, editable scenes and PNGs.
Each pair shows the same facts. Its type pages explain the source and show how
to run it in a project with Draw installed.

The [blind authoring scenarios](blind/README.md) supply reader questions and
separate expected answers for testing how an author uses the skill.

Use the [legacy examples](../../skills/locus-draw/SKILL.md#legacy-mode-for-locus-map-and-existing-sources)
when working with Locus Map or existing `LM_*` sources.

## Rebuild the example images

Run from a clean checkout with PlantUML and Graphviz `dot` on `PATH`. Set
`CHROMIUM_PATH` to an installed Chromium or Chrome executable. The output
path is relative to the checkout root or absolute and must be new.

```sh
npm ci --no-audit --no-fund
sh scripts/rebuild-skill-examples.sh examples/out/skill-check
```

The output mirrors `skills/locus-draw/assets/`. Each PlantUML type includes
`native.png` for comparison. Build details stay in the matching `.build`
directory. To rebuild selected material and compare the corresponding files,
pass paths relative to the asset root.

```sh
sh scripts/rebuild-skill-examples.sh examples/out/selected types/c4-context common-cases
node scripts/check-skill-examples.mjs examples/out/selected types/c4-context common-cases
node scripts/check-skill-examples.mjs examples/out/skill-check
```

The check compares decoded PNGs, SVGs and editable scene content. Inspect
each difference before replacing only the affected original. Rebuild the SVG
fragment before reusing it. The five compatibility starters produce scenes
on demand. Keep those scenes in the output directory.

## Update the diagram catalog

Edit comparison pages under `docs/catalog/` by hand. Use the type matrix
to declare each route. Put commands, preview links and line explanations
on the reader page. The generator updates only the Markdown index, HTML
and JSON. It reads the same files for the offline comparison.

```sh
npm run catalog:generate
npm run catalog:check
```

## Update the active comparison catalog

After updating the shipped examples or their guides, refresh the tracked catalog above
and optionally rebuild the standalone offline comparison report (with embedded base64
PNGs, editable scenes, and live native PlantUML renders):

```sh
npm run catalog:offline
```

For backward compatibility, `node scripts/build-skill-catalog.mjs` runs the same
standalone offline build (`--standalone --with-plantuml`), and
`node scripts/build-skill-catalog.mjs --standalone` builds a pure-Node offline bundle
without requiring PlantUML. With Locus installed, the default standalone output replaces
`catalog.html` on the project's report shelf (normally `.reports/catalog.html` in the
main checkout). To choose a custom output file, pass `--out <file>` or a positional
filename. Relative output paths start at the current working directory. The report works
offline.
