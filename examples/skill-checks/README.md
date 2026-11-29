# Locus Draw examples and skill checks

Open the [diagram type catalog](../../skills/locus-draw/SKILL.md#choose-the-diagram-type)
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

Each type's output directory under `types/` contains the native PlantUML PNG,
the Draw transfer scene, PNG and diagnostics under `transfer/`, and the
JavaScript scene and PNG. Compare the three images and inspect diagnostics
before copying the Draw scene and PNG pairs into `skills/locus-draw/assets/types/`.
The `legacy/` output contains the compatibility builds and JavaScript starter.

## Update the active comparison catalog

After updating the shipped examples or their guides, refresh the same project
report from the checkout containing those changes. The generator reads the
[shipped categories](../../skills/locus-draw/references/diagram-types.md) and
renders each native PNG with PlantUML. Draw text and JavaScript use the PNGs
and editable scenes shipped beside their sources.

```sh
node scripts/build-skill-catalog.mjs
```

With Locus installed, this replaces `catalog.html` on the project's report
shelf (normally `.reports/catalog.html` in the main checkout). To choose an
output without Locus, pass its filename as the first argument. Relative output
paths start at the current working directory. The report works offline.
