---
title: Locus Draw Library contract
type: overview
status: active
updated: "2026-12-22T20:18:03Z"
source_commit: "5ff140acf63e"
update_event: "user_request"
context: "changes=L files=13 task=T-29"
description: "Defines the portable directory layout, library.json v1 manifest schema, component/theme contracts, conventional discovery, and read-only CLI for Locus Draw Libraries."
---

# Locus Draw Library contract

A **Locus Draw Library** is a portable, static folder unit that bundles domain
agent rules, reusable JS/TS card and connector components, frozen theme tokens,
and custom SVG/PNG asset packs under a single `library.json` (`schemaVersion: 1`)
manifest.

For a walkthrough with runnable examples, see
[Build custom asset packs and libraries](../../guides/custom-libraries.md) and
the reference implementation in the repository at
[`examples/custom-libraries/football-tactics/`](https://github.com/locus-forge/locus-draw/tree/main/examples/custom-libraries/football-tactics).

## Design principles and v1 scope

- **Zero heavy plugin runtime:** Components remain ordinary ES modules
  (functions or classes) importing `@locus-forge/locus-draw` and returning
  `PlacedBlock`, `RoutedConnection`, or the exported `PlacedModule<TPorts>`
  type (`{ id, block, ports, details? }`). There is no
  dynamic plugin loader, monkey-patching, or mandatory base-class hierarchy.
- **One portable layout across all scopes:** The same directory structure works
  as a personal library (`~/.locus-draw/library/`), a project-local library
  (`.locus/draw/library/`), a tracked team folder (`draw-library/`), a Git
  repository, or an npm package.
- **Static, safe discovery:** `locus-draw library list`, `locus-draw library show`,
  and `locus-draw settings` parse `library.json` only and never import or execute
  library JavaScript modules. Importing a library's `.mjs` components or themes
  executes module code in Node, so only import libraries trusted for the task.
- **Single registration point:** Registering one library entry (or placing it in
  a conventional path) surfaces its `SKILL.md` guidance, component and theme
  metadata, and bundled `packs` in both `locus-draw assets` and
  `AssetRegistry.fromConfig()`.
- **Backwards compatibility:** Existing `libraries` entries pointing directly to
  loose `.mjs`, `.js`, `.cjs`, `.ts`, or `.md` files remain supported as
  `format: "legacy-file"`.

**Non-goals in v1:** dynamic runtime card injection into `diagram.flow` or
schema-v1 PlantUML/JSON profiles, a built-in remote package registry, general
`.excalidrawlib` sidebar export (Excalidraw's v2 library format carries
`libraryItems` without a scene `files` table for SVG/PNG image elements), and
interactive scaffolding (`locus-draw library init` is deferred to v1.1).

## Portable directory layout

![Portable Locus Draw Library directory layout](resources/draw-library-tree.png)

[Diagram source](resources/draw-library-tree.mjs) (run `node docs/contracts/library/resources/draw-library-tree.mjs` from a checkout to regenerate an editable `.excalidraw` scene).

Only `library.json` is required to qualify as a structured Locus Draw Library.
Every subfolder (`SKILL.md`, `components/`, `themes/`, `packs/`, `examples/`) is
optional and declared explicitly in `library.json`.

## Scopes, discovery, and precedence

| Scope | Conventional location | Profile file | Typical owner |
| --- | --- | --- | --- |
| **User (personal)** | `~/.locus-draw/library/` | `~/.locus-draw/settings.json` | Individual author across repositories |
| **Project (local)** | `.locus/draw/library/` | `<git-root>/.locus/locus.draw.json` | Local workspace (often gitignored) |
| **Project (shared in Git)** | `draw-library/` (or `docs/draw-library/`) | `<git-root>/.locus/locus.draw.json` | Team tracked in the consuming repo |
| **Shared repo / npm package** | Submodule, sibling checkout, or `node_modules/<pkg>/` | Project or user profile | Multi-repo team design system |

### Registration in profiles

Register a structured library directory, an explicit `library.json` path, or a
legacy loose file in `.locus/locus.draw.json` or `~/.locus-draw/settings.json`:

```json
{
  "method": "js",
  "style": "handwritten",
  "libraries": [
    {
      "name": "team-arch",
      "path": "../draw-library"
    }
  ]
}
```

### Resolution and precedence rules

1. **Profile-relative paths:** Relative `libraries[].path` entries resolve
   against the directory containing the profile file; `~/` expands against
   `os.homedir()`.
2. **Portable paths and canonical containment:** Inside `library.json`, every
   path (`guidance`, `packs[].path`, `themes[].module`, `components[].module`,
   `examples[].path`) must use portable forward-slash (`/`) relative segments
   and resolve inside the library root. Leading `/` or `\`, UNC paths, Windows
   drive prefixes (`C:...`), `~/` prefixes, `..` traversals escaping root (with
   `/` or `\`), and symlinks resolving outside the library root (including
   `library.json` itself) are rejected with `LIBRARY_PATH_ESCAPE` before reading
   target bytes. Remaining in-root backslashes are rejected with
   `LIBRARY_INVALID`. Downstream custom asset packs enforce canonical
   containment inside the pack root for `manifest.json`, image files, and
   `svg/` scans.
3. **Library precedence (highest to lowest, deduplicated by `name` and canonical root):**
   1. Explicit project `libraries` in `.locus/locus.draw.json` (`discovery: "explicit"`)
   2. Conventional project library at `<project-root>/.locus/draw/library/library.json` (`discovery: "convention"`)
   3. Explicit user `libraries` in `~/.locus-draw/settings.json` (`discovery: "explicit"`)
   4. Conventional user library at `~/.locus-draw/library/library.json` (`discovery: "convention"`)
   Shadowed lower-priority entries (by `name` or canonical root) are skipped
   before target validation so an unrelated shadowed library cannot break a
   higher-priority library.
4. **Unified asset pack precedence (highest to lowest, deduplicated by pack `name`):**
   1. Explicit `assetPacks` from the project profile
   2. Manifest-declared `packs` from resolved project libraries
   3. Explicit `assetPacks` from the user profile
   4. Manifest-declared `packs` from resolved user libraries

## `library.json` manifest schema (v1)

Unknown top-level or nested keys are rejected strictly.

| Field | Required | Constraints |
| --- | --- | --- |
| `schemaVersion` | Yes | Literal integer `1`. Other values fail with `LIBRARY_SCHEMA_VERSION`. |
| `name` | Yes | Lowercase slug `/^[a-z0-9][a-z0-9_-]*$/`. If a profile entry uses a different alias, both `name` (alias) and `manifestName` are reported. |
| `version` | No | Non-empty string for provenance. |
| `description` | No | Non-empty string, at most 240 characters. |
| `guidance` | No | Relative `.md` file path inside the library root (typically `./SKILL.md`). |
| `packs` | No | Array of `{ name, path }`. `name` must match `/^[a-z0-9][a-z0-9_-]*$/`, be unique within the manifest, and not reuse reserved names (`core`, `trading`, `general`, `tech`, `all`). `path` must resolve to a directory inside the library root. |
| `themes` | No | Array of `{ name, module, export?, summary? }`. `export` defaults to `name`. `module` must be a regular file inside the library root. |
| `components` | No | Array of `{ name, kind, module, export?, style?, summary, props?, returns? }`. `kind` is one of `card`, `connector`, `frame`, `composite`, `helper`. `style` defaults to `function` (`function` or `class`). `props` accepts string names or `{ name, type?, required?, default?, description? }` objects with unique names. |
| `examples` | No | Array of `{ name, path, summary? }` pointing to runnable scripts inside the library root. |

### Diagnostic error codes

| Code | Condition |
| --- | --- |
| `LIBRARY_NOT_FOUND` | Registered directory, `library.json`, legacy file, or named library in `library show` does not exist. |
| `LIBRARY_JSON` | Malformed JSON in `library.json`. |
| `LIBRARY_SCHEMA_VERSION` | Missing or unsupported `schemaVersion`. |
| `LIBRARY_INVALID` | Unknown key, wrong field type, invalid slug, description over 240 chars, duplicate item name, or reserved pack name. |
| `LIBRARY_PATH_ESCAPE` | A manifest path is absolute, traverses above the library root, or follows a symlink outside the library root. |
| `LIBRARY_TARGET_MISSING` | A declared `guidance`, `module`, `pack`, or `example` target does not exist or has the wrong file/directory type. |

## Agent rules, components, and themes

### Thin agent rules (`SKILL.md`)

Keep the library's `SKILL.md` concise (~30–80 lines) and additive:

- Define domain vocabulary, visual/color semantics, and when to choose each
  custom card, frame, or connector.
- Leave installation, layout, native routing, `scene.export()`, and visual
  verification to [the Locus Draw skill](../../../skills/locus-draw/SKILL.md).

### Component and geometry invariants

Both plain functions (`fn(scene, x, y, props)`) and stateful builder classes
(`new Builder(theme).place(scene, x, y, props)`) follow four invariants:

1. **Measure all text:** Use `nodeCard` (which honors per-row `row.color` and
   `row.role` overrides from `ContentCardRow`) or `fitCard` / `fitText` so
   multi-line cards grow dynamically without text overlap. Never size frames via
   hardcoded `lines * constant`.
2. **Expose a bindable frame (or live `ports` map):** Return
   `scene.group(elements).withBindingTarget(frame)` pointing to one active,
   unrotated `rectangle`, `ellipse`, or `diamond`. For `kind: "composite"`
   components that expose multiple connection points, return a typed
   `PlacedModule<TPorts>` (`{ id, block, ports, details? }`) whose `block`
   owns every emitted element and refreshes every bindable `PlacedBlock` in
   `ports` when translated or wrapped in `layout.section` / `layout.windowFrame`
   (declare `"returns": "PlacedModule"` in `library.json`).
3. **Keep inner chrome inside `frame` bounds:** Native binding validation
   requires `bounds(block) === bounds(frame)`. Reserve internal padding for
   icons and badges instead of protruding outside the frame.
4. **Place before connecting:** Position blocks first, route with
   `layout.connectRouted(scene, a, b, { bindings: true })`, and verify with
   `assertNativeBindings(scene.elements, { requireBoundArrows: true })`.

### Frozen theme tokens (`themes/*.mjs`)

Export deterministic `Object.freeze(...)` token objects (surface, border, ink,
muted ink, radius, padding, typography sizes, and status/domain tones) and
accept an optional `theme` prop on each component for local overrides.

## CLI discovery and API surface

Both CLI subcommands are strictly read-only and never execute library code:

```sh
locus-draw library list [--project DIR] [--json]
locus-draw library show <name> [--project DIR] [--json]
```

- `locus-draw settings [--project DIR]` reports resolved `libraries` (with
  `format`, `discovery`, `rootDir`, `manifestPath`, and `guidancePath` for
  structured libraries) and merges manifest-declared `packs` into `assetPacks`
  (annotated with `library: <name>`).
- `locus-draw assets` (`packs`, `groups`, `list`, `show`, `search`) and
  `AssetRegistry.fromConfig()` / `AssetRegistry.fromConfigSync()` consume the
  unified pack list automatically.
- Programmatic helpers `loadLibraryManifest`, `loadLibraryManifestSync`,
  `resolveLibraries`, and `resolveLibrariesSync` are exported from
  `@locus-forge/locus-draw/settings`.
