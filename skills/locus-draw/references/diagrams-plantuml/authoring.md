# Transfer PlantUML to Excalidraw and PNG

Use this route for ordinary PlantUML. PlantUML lays out the source and Draw
transfers its SVG pages to editable Excalidraw shapes, text, and lines. Draw
exports each image from the corresponding scene after Excalidraw restores it.
For the previous C4 subset or schema-v1 JSON use the [legacy commands](../legacy/build-and-preview.md).

Choose a [diagram type](../composition-types/index.md), then check its **Limits**.
For an image in native notation go directly to [PNG](#native-png) or [SVG](#native-svg).
[Verify the output](checks.md) for the selected route.

**Hard rules and pre-build traps:**
- **Fresh `--out-dir` per build:** `locus-draw build` refuses an existing output directory (`OUTPUT_EXISTS`); iterate in a scratch folder (`out/attempt-1`) and copy only the accepted result to the final destination.
- **`--style handwritten` is font-only:** `--style handwritten` switches transferred text to Excalifont without changing colors or wrapping. After `!include <C4/...>`, also `!include draw-style.iuml` (or call `UpdateRelStyle("#000000", "#52647A")`) so C4 relation text does not render in low-contrast `#666666` gray ([PlantUML styling](style.md)).
- **`SANDBOX` local-only includes:** PlantUML runs with no network or parent-directory file access; URLs, variable-computed `!include` paths, `!import`, external `!theme … from`, and `<img>` are refused (`PLANTUML_INCLUDE_REFUSED`).
- **`@startdot` uses Graphviz directly:** DOT diagrams require `dot` (`GRAPHVIZ_DOT` or `PATH`) and Graphviz attributes; `!include draw-style.iuml` is invalid inside `@startdot`.
- **Grid placement scope:** `'draw: place <alias> at (col, row)` moves individual named grid items reported in `<stem>.grid.json`—it cannot reposition sequence lifelines or move a populated C4/DOT boundary as a unit.

## Source comments

Put the [source record](../explanations/index.md#source-record) on single-quote
lines immediately after the opening `@start…` directive, outside details and
placement metadata. Omit Draw attribution for native-only work.

```plantuml
@startuml
' Purpose: Message sequence
' Output format: Single image
' Composition: Sequence diagram
' Authored with: Locus Draw [authoring version]
Client -> API : Request
API --> Client : Reply
@enduml
```

## Run a build

Install [Draw](../setup/installation.md#install-draw), a compatible browser and PlantUML
with its Java runtime. [Optional setup](../setup/installation.md#optional-tools) can add missing tools.
Draw looks for PlantUML on PATH, then for the managed JAR. The examples were built with PlantUML 1.2026.6. Supply
an executable or JAR via `--plantuml` or `LOCUS_DRAW_PLANTUML` to override `PATH`.
Install Graphviz `dot` for diagrams that need it, including the DOT example.
Draw resolves `GRAPHVIZ_DOT` or finds `dot` on `PATH`. A sequence diagram
can build without Graphviz.

Select the appearance using [settings precedence](../setup/settings.md#apply-the-skill-recommendations).
For the recommended handwritten appearance, add `--style handwritten` to the
build below. A saved handwritten profile also selects it. Use `--style default`
when the user asks to keep the source appearance despite that profile; for
`draw` or a custom `.iuml`, follow [PlantUML styling](style.md).

```sh
# From the consuming project, with CHROMIUM_PATH pointing to the executable.
npx --no-install locus-draw build --source diagram.puml --out-dir out/attempt-1 --chromium "$CHROMIUM_PATH"
```

Use a fresh output directory. The command also reads `CHROMIUM_PATH` directly.
Add `--svg` to export SVG alongside PNG from the same scene. Both images
include Draw's appearance and placement.
`--timeout` accepts a budget in milliseconds per attempt. A successful run
writes the following:

| Output | What to inspect |
| --- | --- |
| `<stem>.excalidraw` | The editable scene, with PlantUML geometry, labels and links transferred where supported |
| `<stem>.png` | Image exported from that scene |
| `<stem>.svg` | Vector image exported from the same scene when requested with `--svg` |
| `<stem>.grid.json` | Named shapes and their centers, grid cells, and placements |
| `<stem>.details.json` | Details and sources for named elements, when the page has records |
| `diagnostics.json` | PlantUML version, page files, renderer checks, simplifications, and warnings |

The first page uses the source stem and subsequent pages add `_001`, `_002`
and so on. PlantUML determines the actual pages, including `newpage` and
preprocessed content. Draw checks that the files match the renderer's log.
Each page is restored before the output directory is published.

## Native PNG

Use the same source if the reader needs PlantUML's own rendering. PlantUML
writes the image beside the source. Run it in a working copy of the
diagram directory when keeping the packaged PNG intact.

```sh
plantuml -tpng diagram.puml
```

## Native SVG

Use PlantUML directly for a vector image with PlantUML's rendering.

```sh
plantuml -tsvg diagram.puml
```

Draw directives for [placement](layout.md) and [details](details.md) are
comments in native PlantUML. Inspect both outputs when exact typography or
individual SVG features matter. Excalidraw uses different font metrics and
some SVG features are simplified.

## Includes and file access

Standard library includes such as `!include <C4/C4_Context>` work. For local
files, use a literal relative path to a file in the source directory, one of
its subdirectories, or the Draw resources. Draw expands `!include`,
`!include_once`, `!include_many` and `!includesub` from those roots. The
opened file must resolve inside an allowed root. Use a trusted directory
tree that stays stable for the duration of the build.

PlantUML evaluates conditionals and renders the expanded source in its
`SANDBOX` profile with no network or local file access. A missing local
include can be skipped by PlantUML in an inactive conditional. Keep includes
local and explicit. Move remote content you are allowed to use into the source
tree before building. Draw refuses external or computed reads, including
URLs, paths or links outside the roots, variable-built include paths,
`!import`, external `!theme … from`, file-reading functions, `<img>`, and
DOT `image`, `shapefile`, `imagepath`, and `fontpath`. The Graphviz guard
also checks the DOT PlantUML generates after preprocessing.
To place a finished SVG in a Draw scene, use [JS/TS composition](../diagrams-js/authoring.md#reuse-an-svg-diagram).

## Diagnose a refusal

Read the CLI's JSON on stderr for a failure and `diagnostics.json` for a
successful build with warnings. Correct the original source and retry in a
new output directory. A build failure does not publish a partial diagram.

| Code | What to check |
| --- | --- |
| `CLI_ARGUMENT`, `SOURCE_FORMAT`, `SOURCE_SIZE` | Command flags, a regular supported source file, and the 4 MiB input limit |
| `OUTPUT_EXISTS` | Choose a new output path |
| `BROWSER_REQUIRED`, `BROWSER_TIMEOUT`, `BROWSER_BUILD_FAILED` | Chromium executable, export timeout, and exact renderer failure |
| `PLANTUML_REQUIRED`, `GRAPHVIZ_REQUIRED` | PlantUML or `dot` installation and executable discovery |
| `PLANTUML_INCLUDE_REFUSED` | Remove the unsafe read or replace it with a permitted literal local include. A Graphviz guard refusal can name an attribute without a source line. |
| `PLANTUML_FAILED` | PlantUML syntax, a failed `dot`, missing or unexpected SVG pages, or a PlantUML error image |
| `PLANTUML_RASTER`, `TRANSFER_INVALID_SVG`, `TRANSFER_UNSUPPORTED` | The produced page is raster, malformed, or contains a construct Draw cannot transfer. Use a representable source if editability is needed. |
| `TRANSFER_RESTORE_CHANGED` | Official restore would change the scene. Preserve the source and the reported change when diagnosing it. |
| `TRANSFER_SIMPLIFIED_*`, `TRANSFER_UNBOUND_END` | Inspect the affected shape or link. Check bindings if a link must follow a moved endpoint. |
| `TRANSFER_INCLUDE_REPEATED` | With a PlantUML version other than 1.2026.6, check the effect of repeated includes |
| `TRANSFER_LEGACY_DIALECT` | An included `locus-map.puml` marks the previous dialect. To preserve its calls, build explicitly with `--mode legacy`. |
| `DRAW_*` for a source comment record | Read [placement](layout.md) or [details](details.md), as appropriate |
