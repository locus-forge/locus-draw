# Bundled asset provenance

## Project-authored bundled assets

The project maintainers attested on 2026-07-18 that the complete bundled `core`
and `trading` SVG asset set was authored for this project. This is the explicit
provenance statement for the original 128 assets in the two manifests.

- `assets/core/manifest.json` — 64 original project-authored SVGs.
- `assets/trading/manifest.json` — 64 original project-authored SVGs.

Each manifest descriptor binds this statement to the shipped file through its
exact `provenance.svg_sha256` value.

The assets are distributed under the repository's top-level
[`MIT` license](../LICENSE). Manifest provenance therefore records:

- `source_kind`: `project-authored`
- `source_ref`: `assets/PROVENANCE.md#project-authored-bundled-assets`
- `license_spdx`: `MIT`
- `attribution`: `Project-authored by Locus Forge contributors.`

This record relies on the maintainers' attestation; Git authorship alone is not
treated as proof of asset authorship. Catalog generation fails if an SVG is
missing, its recorded hash differs, its attestation binding is absent, or its
SPDX identifier is not the allowed `MIT` value. Any future third-party asset
requires a separately verified source, license, and attribution before it can
enter a bundled manifest.

## Architecture outlines

The twelve `arch_*` drawings were authored for Locus Draw on a 24-unit grid. They ship under the project’s MIT license in the core pack. Their descriptors reference this section and identify the packaged SVG before any per-card ink is applied.

## Monochrome icon packs

The project maintainers attested on 2026-12-05 that the bundled monochrome `general` (64 SVGs) and `tech` (64 SVGs) packs were authored for Locus Draw on a 512-unit `currentColor` grid. They ship under the repository's top-level [`MIT` license](../LICENSE). Their descriptors reference this section (`assets/PROVENANCE.md#monochrome-icon-packs`) and bind each packaged SVG through its exact `provenance.svg_sha256` digest.
