# Install Draw and choose a build route

## Install Draw

1. Use Node.js `^20.19.0 || >=22.12.0` in the project that will hold the diagrams.
2. If Draw is missing, install the published package. When testing a candidate, set `DRAW_ARCHIVE` to the supplied tarball and use `npm install "$DRAW_ARCHIVE"` instead.
3. Add the optional engines only when the requested layout needs them.

```sh
npm install @locus-forge/locus-draw
# Optional engines for automatic graph layout
npm install @hpcc-js/wasm-graphviz@1.29.2 libavoid-js@0.5.0-beta.5
```

- The package includes the Excalidraw 0.18.1 export page, local fonts, layout assets and `playwright-core`. No Vite or Excalidraw package installation is needed.
- JS/TS scenes can export with the included resvg WASM library and packaged fonts. See [image export](javascript-authoring.md#export-a-scene-and-png).
- PlantUML transfer and legacy builds require Chromium. An explicit `--chromium` or `CHROMIUM_PATH` takes precedence over the Draw-managed shell and system browser. Never attach to a running user session.
- For ordinary PlantUML, check [transfer requirements](transfer.md#run-a-build). Legacy source commands need neither PlantUML nor Java.

### Optional tools

`locus-draw doctor` prints JSON for detected tools, the automatic JS renderer
and PlantUML transfer readiness. It probes headless startup and checks the
PlantUML version without installing anything. Check Graphviz separately for
diagrams that need it. Setup is an operator action. Never download tools
during an export.

- `locus-draw setup chromium` reuses a working browser or installs the
  Playwright Chromium headless shell into Draw's per-user cache.
- `locus-draw setup remove chromium` deletes that cache's browser directory.
  This affects all Draw projects using that directory. System browsers and
  Playwright's general cache are untouched.
- `locus-draw setup java` and `locus-draw setup graphviz` use Homebrew,
  APT or WinGet. The system package manager may install additional dependencies.
  Draw never invokes sudo. If permissions or package agreements prevent an
  unattended install, use the system package manager directly, refresh PATH
  and run `locus-draw doctor` again.
- `locus-draw setup plantuml` checks Java and downloads a versioned JAR from
  Maven Central when no PlantUML installation exists. Draw verifies the
  archive and its version before publishing it to the per-user cache.

Draw's cache is the `locus-draw` directory under the user's macOS Library
Caches, Windows local application data or Linux XDG cache (default `~/.cache`).
Uninstalling the npm package preserves these downloads.

### Projects without local `node_modules`

Node ESM ignores global installs and `NODE_PATH`, and `npx -p` only extends
`PATH` without enabling bare ESM imports. Never hardcode a machine-specific
`file:///.../.nvm/.../dist/index.js` path in a diagram script.

When Draw is installed globally (`npm install -g @locus-forge/locus-draw`) and
the repository has no `package.json` or local `node_modules`, load the root API
(including `layout`) in one `createRequire` call inside your `.mjs` script:

```js
import { createRequire } from "node:module";
const { Scene, nodeCard, layout } = createRequire(import.meta.url)("@locus-forge/locus-draw");
```

Run with `NODE_PATH` set to the matching global root (`node` and `npm` must
belong to the same installation; a nearer local `node_modules` takes precedence
when present):

```sh
# POSIX shell
NODE_PATH="$(npm root -g)" node diagram.mjs out/diagram
```

```powershell
# PowerShell
$env:NODE_PATH = (npm root -g); node diagram.mjs out/diagram
```

Keep a local project install for typed `.ts` scripts.

## Locate the installed skill

Resolve the packaged skill path from the consuming project (or with `NODE_PATH`
for a global install), not a neighbouring source checkout:

```sh
# Local project install
node -p 'require.resolve("@locus-forge/locus-draw/skill")'

# Global install without local node_modules (POSIX shell; PowerShell: set $env:NODE_PATH first)
NODE_PATH="$(npm root -g)" node -p 'require.resolve("@locus-forge/locus-draw/skill")'
```

Read the returned `SKILL.md` filesystem path as Markdown.

## Legacy source commands

Use the previous dialect for Locus Map or existing `LM_*` or schema-v1 JSON
sources.
When copying a source that uses `LM_*` or closed tags, also copy
[the compatibility stub](../assets/locus-map.puml) and point the source's
`!include` at its relative path. Keep the basename `locus-map.puml`.

### Export a PlantUML-compatible preview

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
Use [canonical printing](plantuml.md#printing-back) when the details must round-trip.
The `printPlantumlPreview(source)` API returns text only and retains the include
`artifacts/locus-map.puml`; its caller must provide the packaged stub at that path.

### Optional compile, then the actual build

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

### Diagnose a refusal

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
| Source diagnostics | Repair the statement using the [language contract](plantuml.md) |

Argument, source and browser failures happen before a build publishes its output.
An I/O failure during publication can leave an incomplete directory: inspect it,
preserve evidence and use a new attempt directory. Directory existence alone is
not a successful build. Never use a converter, mock builder or PlantUML preview
as proof of this standalone rendering path.
