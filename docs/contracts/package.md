---
title: Package surface and distribution
type: overview
status: active
updated: "2026-12-19T19:58:40Z"
source_commit: "133065359008"
update_event: "user_request"
context: "changes=L files=12"
description: "Package identity, export modes and distribution."
---

# Package surface and distribution

Locus Draw is the `@locus-forge/locus-draw` package.
Its repository is [`locus-forge/locus-draw`](https://github.com/locus-forge/locus-draw).
The repository metadata, issue URL, homepage, lockfile, CLI package identity and
installed-package probes use that identity.

## What the package ships

- A JavaScript/TypeScript API for authoring diagrams: strict templates, named
  graphs, and the lower-level `Scene`, `AssetRegistry` and `layout` composition.
  Save an editable Excalidraw scene or use `Scene.export()` to produce the scene, PNG and diagnostics.
  Pass `{ svg: true }` to also write `scene.svg`.
- Pure-Node HTML/SVG output via `Scene.renderHtml()`, `Scene.toHtml()`, `Scene.writeHtml()`,
  and `@locus-forge/locus-draw/html` (`renderSceneHtml`, `toHtmlFragment`, `toHtmlDocument`) without launching Chromium.
- The `locus-draw` CLI for the PlantUML source route, the Draw style file and
  preferences, examples, data-only specifications and asset discovery (see
  [commands](#commands)).
- Two bundled SVG icon packs under `assets/`.
- The agent skill under `skills/locus-draw/` ([how it works](../guides/author-with-an-agent/author-with-an-agent.md)).

The supported path is JavaScript/TypeScript with npm. Do not use a Python package
path, `uv`, `.venv` or `site-packages` for diagram generation. In an application
integration, the application owns source semantics, view selection, orchestration
and artifact lifecycle; shared geometry, routing and reusable diagram vocabulary
belong in this package.

### Agent skill installation

A direct global npm install runs `postinstall` to install the bundled skill,
including its references and assets, in `~/.agents/skills/locus-draw/`.
See the [installation commands](../../README.md#install) for npm script permissions.
Project installs, transient runs with `npx` and copies installed as dependencies
of another global package leave the user skill directory untouched.
The `/skill` export works even when npm skips install scripts.

Draw adopts an existing manual copy only if its files match the bundle.
It records the version, file names, sizes and timestamps in
`.locus-draw-managed.json` inside the installed skill. On later installs,
Draw replaces the managed directory only if its inventory still matches.
Draw skips symbolic links and keeps other skills intact. Uninstalling the CLI
leaves the skill in place. To resume automatic updates after customizing a
copy, move it outside the skills directory and reinstall Draw globally.

## Exports

The root export and these subpaths keep their runtime and type contracts:

- `layout`, `card`, `graph-layout`, `graph-layout/engines`,
  `graph-layout/prepare-assets`;
- `assets`, `diagram`, `examples`, `package.json`;
- `source`, `markdown`, `html`, `scene`, `scene/browser`, `geometry`, `settings`;
- `skill`, which resolves to `skills/locus-draw/SKILL.md`.

```js
import { Scene, AssetRegistry, diagram, layout } from '@locus-forge/locus-draw';
import { fitCard } from '@locus-forge/locus-draw/card';
import { Bounds, PlacedBlock, row, column } from '@locus-forge/locus-draw/layout';
import { layoutGraph, layoutComponent, layoutSequence } from '@locus-forge/locus-draw/graph-layout';
import { createLayoutRuntime } from '@locus-forge/locus-draw/graph-layout/engines';
import { prepareLayoutAssets } from '@locus-forge/locus-draw/graph-layout/prepare-assets';
import { renderSceneHtml, toHtmlFragment, toHtmlDocument } from '@locus-forge/locus-draw/html';
```

The `graph-layout/engines` entry keeps its Node and browser conditions. Automatic
layout requires `@hpcc-js/wasm-graphviz@1.29.2` and `libavoid-js@0.5.0-beta.5`.
Both remain optional peer dependencies, so consumers using automatic layout must
install them explicitly. Other APIs do not acquire these dependencies. The shared
standalone `build` serves an export page that `npm run build` bundles with
Excalidraw 0.18.1, React, the layout engines and the Cascadia font into
`dist/standalone-client/`, so installing Draw installs neither Vite nor
Excalidraw. The package requires Node.js `^20.19.0 || >=22.12.0`.
`@excalidraw/excalidraw@0.18.1` is an optional peer dependency used only by
the `./scene/browser` entry, which runs in the consumer's own page. Low-level
geometry APIs remain pure; they do not load the browser on import. For browser and application integrations, use the
[graph-layout entry](graph-layout.md), not the Node-oriented root import.

The separate `/markdown` entry supplies CommonMark parsing and visible-text
extraction, while `/source` imports no external parser; see the
[source API](source.md#commonmark-consumers). The `/source`, `/scene`,
`/scene/browser` and `/geometry` exports share one presentation builder with
Locus Map; see [shared scene and geometry](scene.md).

The `files` allowlist includes `dist`, `assets`, `skills`, `docs`,
`locus-draw.png`, `README.md`, `SECURITY.md` and `CONTRIBUTING.md`.
npm also includes the MIT license. The archive excludes `docs/catalog/` and `examples/custom-libraries/`. Links to these resources point to the matching GitHub version. The installed skill keeps the sources, scenes and previews offline.

## Commands

Run the commands from the consuming project. Pass `--help` after the command
to see its options.

### Runtime tools and image export

See [optional tools](../../skills/locus-draw/references/setup/installation.md#optional-tools)
for `doctor`, explicit downloads and removal. Draw never installs tools in
an npm lifecycle hook. [JS/TS export](../../skills/locus-draw/references/diagrams-js/authoring.md#export-a-scene-and-png)
prefers the official renderer. The static resvg path uses the packaged fonts,
records `officialRestore: false` and preserves the scene without editor repair.

### Source commands

`build` transfers ordinary PlantUML by default. `compile`, `preview` and
`build --mode legacy` accept the schema-v1 dialect. Their flags, limits, outputs, exit codes
and refusal codes are owned by [legacy build and preview](../../skills/locus-draw/references/legacy/build-and-preview.md).

| Command | Writes |
| --- | --- |
| `locus-draw compile --source diagram.puml --out source.map.json` | Admitted schema-v1 source JSON in a new file |
| `locus-draw preview --source diagram.puml --out-dir new-preview-directory` | A PlantUML-compatible preview without details, plus the stub; no Chromium |
| `locus-draw build --source diagram.puml --out-dir new-directory --chromium executable` | Transfer from PlantUML: `<stem>.excalidraw`, `<stem>.png` and `<stem>.grid.json` for every page (`<stem>_001.*` and so on after the first), `<stem>.details.json` for a page with details records, plus `diagnostics.json` |
| `locus-draw build --source diagram.puml --out-dir new-directory --chromium executable --mode legacy` | `source.map.json`, `<id>.excalidraw`, `<id>.png` and `diagnostics.json` |

`build` is the only source command that exports PNG or SVG. `--chromium` may come from
`CHROMIUM_PATH`, and `--timeout` sets a per-attempt budget in milliseconds. Every
source command also accepts schema-v1 `.json` input and refuses an existing output.

A `.puml` source is transferred by default. The installed PlantUML draws it to
SVG, and each page becomes an editable scene. Draw exports the PNG from that
scene after the official `restore`. On a transfer build, `--svg` adds a
`<stem>.svg` from the same scene for each page and includes its file name in
the page results. `--plantuml` or `LOCUS_DRAW_PLANTUML` names
the PlantUML executable or JAR. Otherwise Draw checks `PATH` and then its cached JAR.

Draw reads every local include itself: `!include`, `!include_many`,
`!include_once` and `!includesub` of a file in the source directory, its
subdirectories or the Draw resources. It reads a file only after opening it
and confirming that the opened file is the one at its real path inside those
directories. This guarantee is for a trusted directory tree that nothing
changes during the build: a directory on the path that another process swaps
during the build is outside it (owner's decision of 25 November 2026). Each include is replaced by the file's text where it stands, and
PlantUML's preprocessor decides the rest: `!if` branches, and repeats, which
PlantUML 1.2026.6 includes each time for all three directives. With another
PlantUML version a file included more than once gives the warning
`TRANSFER_INCLUDE_REPEATED`. PlantUML comments are not read: `'` lines,
`/' … '/` blocks, and a `/' … '/` that starts or ends a line. An include of a
file that does not exist is left in the text: PlantUML skips it in an inactive
`!if` branch and otherwise reports the error at its line.

PlantUML then renders the expanded text in its `SANDBOX` profile, with no
local file and no network access; the PlantUML standard library (`<C4/...>`)
stays available. Graphviz runs with `SERVER_NAME` set, which stops it loading
images named by `image`, `shapefile` and `imagepath`; it does not cover
`fontpath`, the font directory of Graphviz builds without fontconfig. Because
PlantUML and Graphviz block such reads without a message, Draw refuses them first with
`PLANTUML_INCLUDE_REFUSED`, naming the file, line and target: URLs, paths
outside those directories (also through links), paths built from variables or
functions, `file!N`, `!includedef`, `!import`, `!theme … from`, `%load_json`,
`%file_exists`, `%call_user_func` or `%invoke_procedure` with a function name
that is not a literal, `<img>`, and the DOT attributes `image`, `shapefile`,
`imagepath` and `fontpath`. A call is checked where PlantUML makes one: in a
directive line, and elsewhere only with `(` right after the name, so
`%call_user_func ($x)` in a message stays text. DOT is read with its own
rules, so the same words in a quoted string, an HTML label, a comment (also
`#` after code) or a longer name such as `préimage` are not attributes.

The same four DOT attributes are checked again in the DOT that PlantUML
actually sends to Graphviz, so a name PlantUML's preprocessor assembles (for
example `!$a = "font" + "path"`) is caught too, in `@startdot` and in every
diagram laid out with `dot`. PlantUML runs a guard from the package as its
`dot` (`--dot-path`, which PlantUML 1.2026.6 prefers to the `GRAPHVIZ_DOT` a
launcher sets). The guard refuses such DOT before Graphviz starts, and the
build reports `PLANTUML_INCLUDE_REFUSED` with the attribute, without a line.
DOT whose string or HTML label never ends, or that contains a NUL character
(Graphviz drops a line from a NUL on), is refused the same way, because it
cannot be read as `dot` reads it; strings follow Graphviz's escapes (`\\` is
one element, `\"` a quote), and quoted and HTML strings joined with `+` in any
mix count as one name, as `dot` reads `"font" + <path>`. Clean DOT goes to the real `dot`: `GRAPHVIZ_DOT` if
the caller sets it, otherwise `dot` on `PATH`, taken as an absolute path. A
diagram that needs Graphviz when there is no `dot` fails with
`GRAPHVIZ_REQUIRED`; a sequence diagram builds without it. A `dot` that does
not start, exits with an error or is stopped fails the build with
`PLANTUML_FAILED` and its reason, although PlantUML itself would draw that as
an image and exit 0.

PlantUML draws all pages in one run and logs each file it creates and the
number of images. The build accepts the pages only when the files written are
exactly the files that run logged, so pages follow PlantUML's own reading of
`newpage`, `!if` branches and `%random`. `diagnostics.json` records the
PlantUML version, each page's files and every simplification. A missing
PlantUML, a refused read, a PlantUML error, a missing page, a raster page or an
unsupported SVG element is refused before the output directory exists. So is
a PlantUML error page, recognised by its layout: the empty-diagram page, the
crash report and the page of a failed `dot`. The same words in a note, a label
or a text-only SALT diagram are kept.

The files are written in a directory beside the output. The build then
creates the output directory, refusing if anything exists there, and renames
the written directory onto it; on Windows, which renames a directory only to a
free name, it removes its own empty directory just before the rename. A failed
write leaves no result, and the build does not replace or remove what another
process creates at the output path. A process that deletes or replaces the
directory the build created is not guarded against. `--mode legacy` keeps the
previous Draw dialect (`LM_*` declarations, schema v1); a `.json` source
always uses it.

### Grid placement

`build` can move a named element of a transferred page onto a grid cell. The
records are PlantUML comments, so native PlantUML draws the source as before:

```text
'draw: place publish at (1.5, 3)
'draw: grid step (140, 95)
```

- `place <name> at (<x>, <y>)` moves the center of the element's shape to that
  cell. The name is the element's address in the scene (`customData.plantuml.name`:
  PlantUML's `data-qualified-name` or the Graphviz title). Its last dotted
  segment is enough when it is unique: `loan_store` for
  `library_loans.loan_store`. A name with spaces goes in double quotes and is kept exactly.
- `grid step (<x>, <y>)` sets the step in scene units. Without it, each axis
  takes the median gap between neighbouring rows (columns) of element centers
  in PlantUML's layout, so one irregular gap does not change it. An axis with a
  single row takes the other axis's step.
- Cells are multiples of 0.5. The origin `(0, 0)` is the center of the top-left
  element; x grows to the right and y down. Containers such as boundaries and
  clusters do not set the step or the origin.

When PlantUML draws one page, every record applies to it. Otherwise a record
belongs to the page whose text holds it, counted at each `@start…` line and
each `newpage` after includes are expanded; a `newpage` inside a multi-line
note, legend, title, header or footer is text. Records inside a `/' … '/`
block are ignored. Only the placed element and its group (text, icons) move;
every other element keeps PlantUML's position. Each of its links stays bound
and takes the shortest of three kinds of route that crosses the fewest other
shapes: a straight line between the two outlines (on a rounded corner, the
curve Excalidraw draws),
an elbow along a side of each end, or a route that leaves both ends on the
same side and goes around them. No route passes through the placed element
unless its ends overlap. The link's label goes beside the new route, on the
side it had before, clear of the line, other links and shapes where the
route allows. When the element, a route or a label leaves the PlantUML
canvas, the canvas grows to hold it with a 10-unit margin. A page without
records is transferred unchanged.

Every page also gets `<stem>.grid.json`: the step and where it came from
(`layout`, `other-axis` or `source`), the origin, and for each named element
its exact center, its cell (rounded to 0.001) and the nearest cell a record can
name; a placed element adds `placed.from` and `placed.to`. Named elements
without a shape to place, such as sequence participants, are listed under
`notOnGrid`.

A record is refused before the output directory exists, with its file and
line: `DRAW_COMMAND_UNKNOWN` (another word after `'draw:`),
`DRAW_COMMAND_INVALID` (a malformed record, a step that is not positive, a
second step on a page, one element placed twice), `DRAW_CELL_INVALID` (not a
multiple of 0.5), `DRAW_NAME_UNKNOWN`, `DRAW_NAME_AMBIGUOUS`,
`DRAW_PLACE_UNSUPPORTED` (a sequence participant, or a container whose
contents would stay behind), `DRAW_GRID_UNDEFINED` (too few elements to
measure a step and no `grid step`) and `DRAW_RECORD_PAGE`. The last one
applies to a source PlantUML draws as several pages when the counted pages
differ from the pages drawn, or when the text holds a preprocessor directive
other than `!include…`, `!pragma`, `!theme`, `!log`, `!assert`,
`!dump_memory`, `!startsub` and `!endsub`: a macro, procedure or condition
can make a page break Draw does not see. Move such a diagram into its own
source to place its elements, or remove the directives.

Two warnings name what a placement runs into; the build still succeeds.
`DRAW_PLACE_OVERLAP`: the placed element overlaps another shape, named or
not (a legend is named by its kind and scene id), including a card that
covers it whole; a boundary or cluster that held it may still hold it.
`DRAW_LINK_CROSSING`: a rerouted link or its label crosses another shape, or
the border of a boundary, or the link passes through its other end or the
placed element because the two ends overlap.

### Details and sources

A named element of a transferred page can carry details and sources, as the
`LM_Details` and `LM_Sources` of the previous dialect do. The records are
PlantUML comments, so PlantUML draws the source as before; the scene and PNG
do not change:

```text
/' LM_Details(loan_api)
Handles **loan** requests.
See the [runbook](https://example.test/runbook).
'/
' LM_Sources(loan_api, docs/adr/0007-loans.md, src/loans/api.ts:12-80)
```

- A details block opens with `/' LM_Details(<name>)` alone on its line and
  closes with `'/` alone on its line of the same file. The lines between are
  CommonMark, kept exactly as written: indentation, blank lines and trailing
  spaces included. They cannot hold an `@start…` or `@end…` line, which
  PlantUML reads as a diagram boundary even inside a comment, and the block
  cannot span `!startsub` or `!endsub`, whose `!includesub` leaves lines out.
- A sources line is `' LM_Sources(<name>, <source>, …)`. Sources follow the
  citation rules of the previous dialect: a portable relative path,
  optionally with `:line` or `:start-end`; URLs are refused. Put a value that
  holds a comma in double quotes.
- The name is the element's address in the scene, as for `place`; its last
  dotted segment is enough when it is unique. Records belong to pages as
  `'draw:` records do.
- Records for one element join in source order: details as paragraphs
  (`\n\n`, at most 16,384 characters in all), sources one after another (at
  most 16 in all).

A page with records also gets `<stem>.details.json`:

| Field | Type | Meaning |
| --- | --- | --- |
| `version` | number | `1`, the version of this file's format |
| `page` | number | Page number, from 1 |
| `scene` | string | The page's scene file |
| `elements` | array | One entry per element, in the order of its first record |
| `elements[].name` | string | The element's full name, `customData.plantuml.name` |
| `elements[].kind` | string | The element's kind, `customData.plantuml.kind` |
| `elements[].sceneId` | string | Id of the scene element that links bind to: the binding frame or main shape, else the element's first scene element |
| `elements[].details` | string | Present with details: the joined CommonMark text |
| `elements[].detailsFormat` | string | Present with details: `commonmark-v1` |
| `elements[].sources` | array of strings | Present with sources, in source order |

Before the output directory is written, the build confirms that every entry
names an element of the exported scene with that id and name; otherwise it
fails with `DRAW_DETAILS_UNBOUND`. `diagnostics.json` lists the file and the
number of entries under the page's checks. A page without records gets no
details file.

The calls `LM_Details(id, "text")` and `LM_Sources(id, …)` of the previous
dialect are not records: PlantUML draws them as it does natively, as text, as
a procedure the source defines, or as an error. A source that includes the
stub `locus-map.puml` (any include form; the base name of the included path
counts), whose procedures draw nothing, builds with the warning
`TRANSFER_LEGACY_DIALECT`: its calls are not transferred, so write comment
records instead or build with `--mode legacy`.

A record is refused with its file and line, and nothing is written:

- `DRAW_DETAILS_FORM`, before PlantUML runs: any other comment that starts
  with `LM_Details` or `LM_Sources`. This covers a block that opens and closes
  on one line, ends a line of code, is not closed in its own file or spans a
  part of `!includesub`, a details line comment, a sources block, and a
  diagram boundary inside a details block: an `@start…` line, or an `@end…`
  line that ends a diagram (one before the first diagram bounds nothing). In
  an included file only the lines PlantUML reads count: the selected sub, or
  the file through its first diagram. A details block of an included file
  that PlantUML includes only in part, such as a block whose opening line is
  outside the selected sub, is refused at its opening line; a block wholly
  outside the selection is not read.
- `DRAW_DETAILS_FORM` for the previous dialect's raw block
  `LM_Details(id) <<DELIMITER`, which is not PlantUML: when PlantUML fails at
  that line, the build gives this code with the details block to write instead
  of `PLANTUML_FAILED`, or suggests `--mode legacy`. Where PlantUML draws the
  line, as in a multi-line label or note, it stays text in the scene.
- `DRAW_NAME_UNKNOWN`: no named element on the page. Visible labels are not
  names, and an element PlantUML does not name, such as an activity step,
  cannot carry details.
- `DRAW_NAME_AMBIGUOUS`: a last segment that names several elements.
- `DRAW_DETAILS_UNSUPPORTED`: the name is a link of the page, such as `a->b`.
  PlantUML 1.2026.6 gives a link no name of its own, only its ends, which
  another link can share.
- `DRAW_DETAILS_INVALID`: details without text or with control characters,
  details over 16,384 characters, a source the citation rules refuse, more
  than 16 sources.
- `DRAW_DETAILS_UNBOUND`: the exported scene does not hold the entry's
  element, at the line of the element's first record.

### Style and settings commands

| Command | Writes or prints |
| --- | --- |
| `locus-draw style add --dir source-directory [--project directory]` | The style file beside the source; prints `file`, `include`, `style`, `from` and `copied` |
| `locus-draw settings [--project directory]` | The effective preferences, configured/conventional libraries, and unified asset packs as JSON; writes nothing |
| `locus-draw library list [--project directory] [--json]` | Active configured and conventional libraries parsed statically from `library.json`; writes nothing |
| `locus-draw library show <name> [--project directory] [--json]` | Full resolved guidance, packs, themes, components, and examples for one library; writes nothing |

Bundled asset descriptors use `AssetManifestV3` with English `label`, `description` and flat term arrays. The v2 reader converts English fields on input. [Migrate CLI and API consumers](../guides/icon-packs.md#migrate-search-consumers).

The Draw style file is `skills/locus-draw/assets/draw-style.iuml`, plain
PlantUML: a `<style>` block for every diagram type and, when the C4 library is
included before it, the library's `UpdateElementStyle`, `UpdateBoundaryStyle`
and `UpdateRelStyle`. Its values come from Draw's C4 reference cards: element
fill, border and text colours, border width 1.4, corner radius 8, Arial
(Helvetica in the scene). A source uses it with one line after the start line
and any standard library include:

```text
!include draw-style.iuml
```

`style add` copies the file into the source directory, so native PlantUML
draws the same look that `build` transfers; `build` itself writes nothing
there. The copy is written whole under a short temporary name in the same directory
and then linked to its name, so a failed write leaves nothing there and
concurrent runs leave one copy. An identical file already there is kept
(`copied: false`); a different file or a non-file is refused with
`STYLE_EXISTS`. A `--dir` that is itself a symbolic link is refused with
`STYLE_LINK`; links higher up the path are resolved, and `file` is the real
path. When the effective settings name an own `.iuml`, the command copies that
file under its own name instead; a missing one gives `STYLE_MISSING`. Without
the line a source is drawn as PlantUML draws it, and `build` output is
unchanged.

Transfer preserves fill and border colours, border widths, dashed and dotted
lines, text colours and sizes. A rounded rectangle keeps its dimensions and
uses Excalidraw's native shape and arrow bindings. The editor draws one
radius, capped at a quarter of the shorter side at the current size.
`TRANSFER_SIMPLIFIED_CORNER_RADIUS` identifies each affected rectangle by
page and scene element ID and reports the SVG and rendered radii in scene
units. For a rounded SVG path converted to a rectangle, the source radius is
estimated from its outline. Bold and italic text
becomes regular, because Excalidraw text has neither, and every font other
than a monospaced one becomes Helvetica. Each affected page reports
`TRANSFER_SIMPLIFIED_BOLD` or `TRANSFER_SIMPLIFIED_ITALIC` for the lost styles.
Settings written later in the source take precedence. In C4 a later
`UpdateElementStyle` for an element also
resets its rounded corners. A DOT source (`@startdot`) cannot include the
file: PlantUML and `build` both fail on the `<style>` line, because DOT is
Graphviz text.

`settings` resolves each value from the project profile, then the user
profile, then the defaults `method: text` and `style: plantuml`. The project
profile is `.locus/locus.draw.json` relative to the nearest directory with
`.git` above the current directory (above `--dir` for `style add`), or
`--project`. If that file is missing, Draw reads the old `.locus-draw.json`
in the same project root. The user profile is `~/.locus-draw/settings.json`.
Create or move project profiles manually and keep style paths relative to
their profile file. See the [settings guide](../../skills/locus-draw/references/setup/settings.md)
for a migration example.

```jsonc
{
  "method": "text",  // text or js
  "style": "draw"    // plantuml, draw, handwritten, or a relative .iuml path
}
```

The profile also accepts optional `assetPacks` and `libraries` for [custom icons and components](../guides/custom-libraries.md). Resolve their relative paths from the directory containing the profile.

All keys are optional. The file name of an own style must work as a literal
include line in both PlantUML and `build`: no control characters, surrounding
spaces or quotes, `$`, `%` or `!`, and no URL or `<library>` form. A space
inside the name is fine. Each printed value carries its `source` (`project`,
`user` or `defaults`) and the `path` of the profile that set it; an own style
also gives its absolute `file`. `profiles` reports the project and user paths
and whether each was found. Outside a project, `profiles.project` is null.
When both project files exist, `profiles.project.ignoredLegacyPath` records
the ignored file. A profile that
cannot be used stops the command with the profile path and one code:
`SETTINGS_UNREADABLE` (not a readable regular file), `SETTINGS_JSON` (not
JSON) or `SETTINGS_INVALID` (not an object, an unknown key, or a wrong value,
at its JSON Pointer, with `~` written `~0` and `/` written `~1`). A profile
that is a link to a missing file is unreadable, not absent.

### Scene, example and asset commands

| Command | Writes or prints |
| --- | --- |
| `locus-draw example locus-draw-architecture [--out-dir DIR]` | The package's own architecture scene |
| `locus-draw example architecture-semantic-redraw [--out-dir DIR]` | The [semantic redraw](semantic-redraw.md) reference scene |
| `locus-draw tree-spec spec.json --out output.excalidraw [--layout auto\|tree\|wide-tree\|process-flow\|horizontal-tree\|roadmap-tree\|wbs-tree\|indented-task-tree]` | A tree or process scene from a data-only spec; see [tree specifications](../guides/javascript-authoring.md#tree-layout-and-data-only-specs) |
| `locus-draw semantic-redraw-spec spec.json --out output.excalidraw [--strict-edge-directions]` | A redraw scene from an older data-only spec; see [semantic redraw](semantic-redraw.md) |
| `locus-draw assets [--pack PACK] <command>` | Asset discovery: `packs`, `groups`, `list`, `show`, `search`, `search-many`, `export`; see [assets](../guides/icon-packs.md) |

Without `--out-dir`, `example` writes under `examples/out/baseline/` or
`examples/out/architecture-semantic-redraw/` in the current directory. These commands write editable scenes only; open them in Excalidraw to
inspect or export an image.

## License

The package is distributed under the [MIT license](../../LICENSE),
`Copyright (c) 2026 Locus Forge contributors`. The bundled SVGs carry
[their provenance](../../assets/PROVENANCE.md) and license fields in the asset
manifests. Third-party renderer and layout dependencies retain their own licenses.
The `prepareLayoutAssets` API copies the two layout peer license notices alongside
the libavoid WASM file.

## Distribution boundary

The source manifest is private. `npm run pack:local` builds a private
development archive. `npm run pack:npm` prepares a release candidate from
the staged source at the exact manifest version. The candidate manifest
has `private: false` and omits build scripts and development dependencies.
For the commands and checks, see [contributing](../../CONTRIBUTING.md#verify-an-npm-release-candidate).

GitHub Actions checks PR source syntax, workflow syntax and the full available Git
history and current tree for secrets without extra credentials. On PRs and pushes to `dev` and `main`, it
also runs the release checks, typecheck, a fresh candidate build and a clean
production consumer with the official renderer. A Windows runner tests the source checkout and the same archive with PlantUML, Graphviz and native `cmd.exe`. Full audit JSON is retained as a
run artifact, with advisory counts visible in the log. No workflow publishes a
package or updates `main`.

## Git installations

The `prepare` script builds `dist/` when npm installs a Git revision. A
dependency pinned to a commit also needs the repository that contains that
commit. The initial development history is retained in the private
`locus-forge/locus-draw-initial-scratch` repository for existing consumers.
Use its Git URL with a historical commit, or the current repository URL with
a commit from the new history. The scoped npm package name is
`@locus-forge/locus-draw`.
