# Build and preview legacy sources

Start with [legacy sources](index.md) and [install Draw](../setup/installation.md#install-draw).
When copying a source that uses `LM_*` or closed tags, also copy
[the compatibility stub](../../assets/locus-map.puml) and point the source's
`!include` at its relative path. Keep the basename `locus-map.puml`.

## Export a PlantUML-compatible preview

```sh
npx --no-install locus-draw preview --source diagram.puml --out-dir out/preview-1
```

Choose a new output directory. The command writes `<id>.preview.puml` and
`artifacts/locus-map.puml`, excluding element details from the compatible graph.
It accepts `.puml` or schema-v1 JSON input and only `--source`/`--out-dir`; it
requires no Chromium and refuses `--chromium` or `--timeout`. An existing output
directory is refused with `OUTPUT_EXISTS`. A source with a raw CommonMark
container is not directly runnable PlantUML. The preview command does not run
PlantUML or export a Draw PNG; it does not prove layout, readability or claims.
Use [canonical printing](plantuml-macros.md#printing-back) when the details must round-trip.
The `printPlantumlPreview(source)` API returns text only and retains the include
`artifacts/locus-map.puml`; its caller must provide the packaged stub at that path.

## Optional compile, then the actual build

```sh
npx --no-install locus-draw compile --source diagram.puml --out source.map.json
npx --no-install locus-draw build --source diagram.puml --out-dir out/attempt-1 --chromium "$CHROMIUM_PATH" --mode legacy
```

`compile` writes admitted schema-v1 JSON to a new file. It checks source syntax
and meaning constraints, not rendering or factual claims. It accepts only
`--source` and `--out`; an existing output is refused rather than overwritten.
The parent directory for `--out` must already exist. This is an optional
conversion/diagnostic operation: `build --mode legacy` accepts a legacy `.puml` directly. Schema-v1 JSON always uses legacy mode.

`build` requires a new output directory and accepts `--source`, `--out-dir`,
`--chromium`, `--timeout` and `--mode legacy`. These commands also accept schema-v1 JSON input, including explicitly marked
CommonMark details.
The source must be a regular file of at most 4 MiB, with `.puml` or `.json`
extension; the parser's separate 2,000,000-character limit still applies.
Duplicate, incomplete, unknown or command-incompatible options are refused.
`--timeout` is a positive integer in milliseconds, default 60000, maximum 300000.
It bounds each build attempt: a default-routing fallback gets its own full timeout,
so such a build can take up to twice the value.

A successful build writes:

| File | Meaning |
| --- | --- |
| `source.map.json` | Admitted source used for this build |
| `<id>.excalidraw` | Visual-only official editable Excalidraw scene after conversion and restore; details stay in source JSON |
| `<id>.png` | Official PNG export of the scene with 24 units of padding |
| `diagnostics.json` | Import/layout diagnostics and official conversion/restore checks |

The PNG uses scene bounds; it is **not** Map's fixed 1600×1000 Fit image.
`checks` records `officialScene`, `officialRestore`, `rendererVersion`, element
count and PNG byte count. These checks do not certify final readability, facts,
reader understanding or an interactive edit/save cycle. Inspect the actual image.
The standalone command closes its own browser/server and removes its temporary
assets; it does not own a persistent viewer session.

`build` does not produce a Map document or `check.json`. When those are requested,
continue with the Map companion skill and its real `build-map.mjs --source` path.
An `.excalidraw` scene can be opened by a compatible Excalidraw consumer; only
report an edit/save/reopen check if it was actually performed there.

## Diagnose a refusal

Success exits 0 and writes a JSON result to stdout. Source command failure exits
1 and writes JSON to stderr with `error` and, when available, `diagnostics`.
PlantUML diagnostics retain source path, line and column. `compile` returns its
warnings in the stdout result; `build` stores them in `diagnostics.json` on success.

| Code or error | Action |
| --- | --- |
| `CLI_ARGUMENT` | Correct the selected command's flags; do not guess unsupported options |
| `SOURCE_SIZE`, `SOURCE_FORMAT` | Use a regular supported source file within the limits |
| `OUTPUT_EXISTS` (`build`/`preview`), `EEXIST` message (`compile`) | Choose a new output destination |
| `BROWSER_REQUIRED` | Provide an executable Chromium path, directly or through the environment |
| `BROWSER_TIMEOUT` | Correct the budget or investigate the finite build timeout |
| `RENDERER_VERSION`, `BROWSER_BUILD_FAILED` | Preserve the source and exact error for the runtime owner |
| Source diagnostics | Repair the statement using the [language contract](plantuml-macros.md) |

Argument, source and browser failures happen before a build publishes its output.
An I/O failure during publication can leave an incomplete directory: inspect it,
preserve evidence and use a new attempt directory. Directory existence alone is
not a successful build. Never use a converter, mock builder or PlantUML preview
as proof of this standalone rendering path.
