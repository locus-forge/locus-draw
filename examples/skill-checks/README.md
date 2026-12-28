# Locus Draw examples and skill checks

Open the [diagram type catalog](../../docs/catalog/README.md)
for JavaScript sources, editable scenes and PNGs. Each type page explains
how to run the example in a project with Draw installed.

The [blind authoring scenarios](blind/README.md) supply reader questions and
separate expected answers for testing how an author uses the skill.

## Rebuild the example images

Run from the checkout root. Set `CHROMIUM_PATH` to an installed Chromium
or Chrome executable. Use a new output path, either absolute or relative to
the checkout root.

```sh
npm ci --no-audit --no-fund
sh scripts/rebuild-skill-examples.sh examples/out/skill-check
```

The output mirrors `skills/locus-draw/assets/`. Common cases and SVG examples
also save diagnostics in the matching `.build` directory. To rebuild and compare
a selection, use directories relative to the asset root.

```sh
sh scripts/rebuild-skill-examples.sh examples/out/selected types/c4-context common-cases
node scripts/check-skill-examples.mjs examples/out/selected types/c4-context common-cases
node scripts/check-skill-examples.mjs examples/out/skill-check
```

The check compares decoded PNGs, SVGs and editable scene content. Inspect
each difference before replacing only the affected original. Rebuild the SVG
fragment before reusing it. The minimal example creates its editable scene
on demand. Keep that scene in the output directory.

## Update the diagram catalog

Edit walkthroughs under `docs/catalog/` by hand. Register each type in the
[diagram type index](../../skills/locus-draw/references/composition-types/index.md). Put commands, preview links and line explanations
on the reader page. The generator updates only the Markdown index, HTML
and JSON. The [checkout catalog](../../docs/catalog/index.html) and the offline
catalog use [one template](../../scripts/skill-catalog/docs-catalog.html). The
public index uses repository paths and eight sample icons per
pack. The full galleries are available in the viewer.

```sh
npm run catalog:generate
npm run catalog:check
```

## Build the offline diagram catalog

Open the checkout catalog with the rest of the repository beside it. To move
the catalog into an isolated viewer or send a single file, build the offline
edition from the repository root. It embeds the previews, guides, sources,
available scenes and pack icons. Choose one of the following builds.

```sh
# Install dependencies and build the project first with npm ci.
# Include interactive examples from the two libraries.
npm run catalog:offline

# Build a smaller file with only static previews.
node scripts/build-skill-catalog.mjs --standalone --out build/catalog-offline.html
```

With no arguments, `node scripts/build-skill-catalog.mjs` includes the
interactive examples. Add `--with-demos` to the explicit `--standalone`
command to include these examples at a custom path. The default destination
is `catalog.html` on the Locus report shelf, normally `.reports/catalog.html`
in the main checkout. Pass `--out` or a positional filename to choose another
destination. Relative output paths start at the current working directory.

## Build the GitHub Pages catalog

Use a trusted Git checkout. The full build runs the two library examples
listed in [the resource collector](../../scripts/skill-catalog/catalog-files.mjs).
Run the following commands from the repository root.

```sh
npm ci --no-audit --no-fund
npm run catalog:check
npm run catalog:site
npm run catalog:site:check
```

The site is in `build/catalog-site/`. Publish only that directory. Its URLs
work under a project subpath such as `/locus-draw/`. The generated `catalog.json`
retains repository paths. The HTML maps them to the site's own files and
links to GitHub at the build commit. The **Live HTML examples** filter shows
entries with working previews. **HTML/SVG exportable** also covers examples
that users can export themselves.

Open `downloads/catalog-offline.html` to use the full catalog without a
server. Use `-- --out-dir <directory>` for a separate, empty destination. The build
refuses to replace a directory containing unrelated files.

The [Catalog Pages workflow](../../.github/workflows/catalog-pages.yml)
checks the site on pull requests and uploads the Pages artifact. A PR
cannot deploy it. After publication is approved, choose **GitHub Actions**
as the Pages source and set the repository variable `DRAW_CATALOG_PAGES`
to `true`. Run **Checks** manually on `main` for the first deployment.
Subsequent updates to `main` deploy only after the Linux and Windows checks,
the site build and the browser tests pass. The deploy job verifies that
`main` still points to the tested commit. Clearing the variable pauses
future deployments and leaves the last published site in place.
