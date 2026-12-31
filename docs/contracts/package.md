---
title: Package surface and distribution
type: overview
status: active
updated: "2026-12-27T22:35:55Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=662"
description: "Package identity, export modes and distribution."
---

# Package surface and distribution

Install `@locus-forge/locus-draw` in the Node.js project that will run your
`.mjs` modules. See [Getting started](../guides/draw-a-diagram.md) for a
complete example and [the repository](https://github.com/locus-forge/locus-draw)
for the source.

## What the package ships

- JavaScript APIs with TypeScript declarations for strict templates, named
  graphs, measured layout, the `Scene` drawing API and geometry checks.
- Four bundled SVG packs (`core`, `general`, `tech` and `trading`) and support
  for [custom icons and components](../guides/custom-libraries.md).
- The `locus-draw` CLI for [runtime checks, settings, libraries, examples,
  data-only specs and assets](#commands).
- A local Excalidraw export page, fonts and resvg for images, plus a Node
  renderer for self-contained HTML/SVG.
- The [agent skill](../guides/author-with-an-agent/author-with-an-agent.md)
  under `skills/locus-draw/` with its references and example files.

### Agent skill installation

A direct global install of the published package runs `postinstall` to copy
the skill into `~/.agents/skills/locus-draw/` when npm permits install scripts.
See [installation commands](../../README.md#install). Local installs, transient
`npx` runs and dependencies of another global package leave that directory
alone. The `/skill` export also works when scripts are disabled.

Draw adopts a manual copy only if its files match the bundle. It records
the version, file names, sizes and timestamps in `.locus-draw-managed.json`
inside the installed skill. A later install updates a managed copy only if
its inventory still matches. Draw skips symbolic links and preserves other
skills. Uninstalling the CLI leaves the skill in place. To resume automatic
updates after customization, move the customized copy outside the skills
directory before reinstalling Draw globally.

## Exports

The root entry targets Node.js `^20.19.0 || >=22.12.0`. Import the narrow
subpath for a browser or an application integration.

| Entry under `@locus-forge/locus-draw` | Purpose |
| --- | --- |
| Root, `/diagram`, `/layout`, `/examples` | [Scene composition](api.md), graph helpers and example writers |
| `/card` | Card and text measurement |
| `/assets`, `/assets/browser` | Icon discovery and registries in Node, or lazy SVG loading by canonical ID in a browser |
| `/source` | [Validate diagram data](source.md) and project it to `DrawSceneInput` |
| `/markdown` | [CommonMark parsing and visible text](source.md#commonmark-consumers) |
| `/scene`, `/scene/browser`, `/geometry` | [Build, convert, inspect and repair a drawing](scene.md) |
| `/graph-layout`, `/graph-layout/engines`, `/graph-layout/prepare-assets` | [Measure placement and routes](graph-layout.md), initialize optional engines and prepare their browser assets |
| `/html` | Render SVG pages, compile sanitized external SVGs into viewer artifacts, validate SVG/CommonMark safety, and package self-contained documents or fragments |
| `/settings` | Resolve preferences, asset packs and library manifests |
| `/skill`, `/package.json` | Resolve the bundled `SKILL.md` path and read package metadata |

```js
import { Scene, AssetRegistry, diagram, layout } from "@locus-forge/locus-draw";
import { fitCard } from "@locus-forge/locus-draw/card";
import {
  renderSceneHtml,
  compileSvgHtmlArtifact,
  toHtmlFragment,
  toHtmlDocument,
  assertSafeRenderedSvg,
  renderSafeCommonMark,
} from "@locus-forge/locus-draw/html";
```

### Optional dependencies

Direct use of `createLayoutRuntime()` requires
`@hpcc-js/wasm-graphviz@1.29.2` and `libavoid-js@0.5.0-beta.5`. Install them
when you need automated placement or routing through the graph-layout API.
`layoutComponent` and `layoutSequence` work without those peers. The
[graph-layout guide](graph-layout.md) describes complete positions and routes
and the separate Node and browser initializers.

An application that imports `/scene/browser` for official scene conversion
supplies `@excalidraw/excalidraw@0.18.1` and the required font assets.
`scene.export()` instead uses the prebuilt client in `dist/standalone-client/`
for Chromium. That client includes Excalidraw 0.18.1, React and fonts.
The consumer can export an authored scene without installing
Vite, Excalidraw or the graph-layout peers separately.

## Commands

Run `npx --no-install locus-draw --help` in a project with a local install.
The examples below use `locus-draw` directly when it is on `PATH`.

### Runtime tools and image export

| Command | Effect |
| --- | --- |
| `locus-draw doctor [--json]` | Checks browser startup and reports `chromium`, `resvg` and `jsRenderer` as JSON. Downloads nothing. |
| `locus-draw setup chromium` | Reuses a working browser or installs the Playwright Chromium headless shell in Draw's per-user cache. |
| `locus-draw setup remove chromium` | Deletes the managed Chromium directory shared by Draw projects for this user. Keeps system browsers and Playwright's shared cache. |

See [optional tools](../../skills/locus-draw/references/setup/installation.md#optional-tools)
for cache locations. Neither installation of the package nor normal rendering
downloads a browser.

Run `node diagram.mjs` to execute your drawing code. `scene.write(path)`
writes the editable scene. `await scene.export(outDir, { svg: true })` writes
`scene.excalidraw`, `scene.png`, `scene.svg` and `diagnostics.json`. Omit
`svg` to skip the SVG. Relative paths resolve from the working directory.
Use a new directory. Explicit `overwrite: true` removes the entire destination
after rendering succeeds and before writing the new result.

| `renderer` option | Behavior |
| --- | --- |
| `"auto"` (default) | Tries Chrome or Chromium and uses resvg when no browser is available. An automatic startup failure produces a fallback warning. |
| `"chromium"` | Requires a working browser. Runs official Excalidraw restore and checks text and bindings. |
| `"resvg"` | Uses packaged fonts and WASM, outlines SVG text, and preserves the authored scene with `checks.officialRestore: false`. |

`chromiumPath` takes precedence over `CHROMIUM_PATH`, followed by the managed
shell and system browsers. An explicit browser path or `renderer: "chromium"` disables automatic
fallback. A failed scene check also stops the export. The resvg option ignores
`CHROMIUM_PATH` and rejects `chromiumPath`. For browser operations, `timeoutMs`
defaults to 60,000 and accepts integers from 1 through 300,000.

Check `checks.renderer`, `checks.officialRestore` and `diagnostics` in the
report. See [image export limits](../../skills/locus-draw/references/diagrams-js/authoring.md#export-a-scene-and-png).
For a self-contained HTML viewer use `scene.writeHtml(path)`, which runs in
Node without Chromium.

### Settings and libraries

| Command | Read-only output |
| --- | --- |
| `locus-draw settings [--project directory]` | Effective preferences, configured packs and library summaries as JSON |
| `locus-draw library list [--project directory] [--json]` | Configured and conventional libraries |
| `locus-draw library show <name> [--project directory] [--json]` | Guidance, packs, themes, components and examples for a library |

Draw resolves each preference from the project profile first, then the user
profile, then the defaults below. All keys are optional.

```jsonc
{
  "method": "js",
  "style": "default"  // default or handwritten
}
```

The project root is the nearest directory containing `.git` or the explicit
`--project` directory. Draw looks for `.locus/locus.draw.json` there and
reads the older `.locus-draw.json` only if the first file is absent.
The user profile is `~/.locus-draw/settings.json`. Relative `assetPacks` and
`libraries` paths start at the profile's directory. Library discovery reads
manifests without executing component code. See [library precedence](library/library.md#resolution-and-precedence-rules).

Draw skips obsolete method and style preferences independently. It keeps
supported settings from the same profile, including packs and libraries.
It does not open old style files or rewrite either profile.

Each resolved preference names its `source` (`project`, `user` or `defaults`)
and the profile `path` when applicable. `profiles` reports the files and
whether they exist. Outside a project, `profiles.project` is null. With both
project files present, `profiles.project.ignoredLegacyPath` names the ignored
file. To apply the resolved style in code, use `/settings` explicitly.

```js
import { Scene } from "@locus-forge/locus-draw";
import { resolveBuildStyle } from "@locus-forge/locus-draw/settings";

const scene = new Scene({ style: await resolveBuildStyle() });
```

`resolveBuildStyle("handwritten")` or `resolveBuildStyle("default")` overrides
the profiles. The [skill settings guide](../../skills/locus-draw/references/setup/settings.md)
explains how an agent chooses an appearance. An invalid active profile reports
its file path and a diagnostic.

- `SETTINGS_UNREADABLE` covers unreadable files, non-files and dangling links.
- `SETTINGS_JSON` means the file contains invalid JSON.
- `SETTINGS_INVALID` identifies an invalid object, unknown key or unsupported
  value by JSON Pointer, escaping `~` as `~0` and `/` as `~1`.

### Scene, example and asset commands

| Command | Output |
| --- | --- |
| `locus-draw example locus-draw-architecture [--out-dir DIR]` | Package architecture scene |
| `locus-draw example architecture-semantic-redraw [--out-dir DIR]` | [Semantic redraw](semantic-redraw.md) reference scene |
| `locus-draw tree-spec spec.json --out output.excalidraw [--layout NAME]` | [Hierarchy or process scene](api.md#tree-layout) |
| `locus-draw semantic-redraw-spec spec.json --out output.excalidraw [--strict-edge-directions]` | Editable scene from a [data-only redraw specification](semantic-redraw.md) |
| `locus-draw assets [--pack PACK] <command>` | `packs`, `groups`, `list`, `show`, `search`, `search-many` or `export` |

Without `--out-dir`, the example writers use `examples/out/baseline/` and
`examples/out/architecture-semantic-redraw/` under the working directory.
The example and spec commands write editable scenes. To export an image from
JavaScript, use `scene.export()`.

Bundled asset descriptors use `AssetManifestV3` with English `label` and
`description` fields and flat term arrays. The v2 reader converts English
fields on input. See [search examples and migration](../guides/icon-packs.md).

## License

The package ships under the [MIT license](../../LICENSE). The bundled SVGs
carry [provenance](../../assets/PROVENANCE.md) and license fields in the
asset manifests. Third-party renderer and layout dependencies retain their
own licenses. `prepareLayoutAssets` copies the two layout peer license notices
alongside the libavoid WASM file.

## Distribution boundary

The private source manifest includes `dist`, `assets`, `skills`, `docs`,
`locus-draw.png`, `README.md`, `SECURITY.md` and `CONTRIBUTING.md` in its file
allowlist. npm also includes the license. The archive excludes `docs/catalog/`
and `examples/custom-libraries/`. The release packer rewrites links to these
resources to the matching GitHub tag. The installed skill keeps the diagram
sources, scenes and previews offline.

`npm run pack:local` builds a private development archive. `npm run pack:npm`
uses staged sources at the exact manifest version and packages the prebuilt
code with `private: false` and the skill installation hook. It omits build
scripts and development dependencies. See [release candidate checks](../../CONTRIBUTING.md#verify-an-npm-release-candidate).

## Git installations

The `prepare` script builds `dist/` when npm installs a Git revision. Use a
repository that contains the requested commit. The initial development
history remains in the private `locus-forge/locus-draw-initial-scratch`
repository for existing consumers.
