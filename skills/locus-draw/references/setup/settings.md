# Resolve Draw preferences

Run settings from the consuming project. This read-only command shows
each value and where it came from. Use the reported style when the request leaves appearance open. An explicit request takes priority.

```sh
npx --no-install locus-draw settings
# Use an explicit root for a project without Git or a command run elsewhere.
npx --no-install locus-draw settings --project .
```

## Paths and precedence

Each key is resolved independently in this order:

1. Project profile `<project-root>/.locus/locus.draw.json`. The root is the
   nearest directory with `.git` above the working directory, or the explicit
   `--project` directory.
   Draw reads the old `<project-root>/.locus-draw.json` only when the new
   profile is missing. When both exist, `profiles.project.ignoredLegacyPath`
   identifies the ignored file. Missing keys inherit from the user profile
   or defaults. Fix an invalid active profile at the reported path.
2. User profile `~/.locus-draw/settings.json`. The path is relative to the
   user's home directory.
3. The CLI defaults to `method: js` and `style: default`.

Each value has a `source` (`project`, `user` or `defaults`) and a profile `path` when applicable.
`profiles` shows the files consulted and whether they exist. Its `project` field is null if no project root was selected.

## Apply the skill recommendations

1. Follow an explicit style request first. Otherwise use the resolved `style` from the project or user profile.
2. When `style.source` is `defaults`, use [print C4 cards](../diagrams-js/style.md#standard-c4-cards) and [classic sequences](../diagrams-js/type-sequence.md). For other drawings prefer `handwritten`.
   Pass a requested or configured `{ style: "handwritten" }` to `Scene` or as the second argument to `buildDiagramSpec`. Constructors do not read profiles.
3. Set [fonts and styling](../diagrams-js/style.md) before measuring the layout. Save preferences only when the user asks.

## Choose the scope and values

Save project preferences in `.locus/locus.draw.json`. Create the directory
and file in the project as needed. If teammates share the preferences,
track the file in Git. If the repository ignores the entire `.locus/`
directory, use a contents rule such as `**/.locus/*` and add the exception
`!/.locus/locus.draw.json`.

For [icon lookup](icon-catalog.md), resolve pack and library paths from the profile directory. Only configure local folders you have installed. Discovery does not import components or themes.

Use strict JSON with the optional keys `method`, `style`, `assetPacks`, and
`libraries`. Remove a key to inherit its value from the next level.

```json
{
  "method": "js",
  "style": "handwritten",
  "assetPacks": [{ "name": "science", "path": "../packs/science-pack" }],
  "libraries": [
    {
      "name": "football-tactics",
      "path": "../libraries/football-tactics"
    }
  ]
}
```

| Key | Values and effect |
| --- | --- |
| `method` | Optional. The supported value is `js`. |
| `style` | `handwritten` selects Excalifont. `default` leaves typography and appearance to the script. |
| `assetPacks` | Optional array of `{ name, path }` entries pointing to local SVG/PNG icon pack directories (with or without a `manifest.json`), such as `science`, `humanities`, or `football`. Paths resolve relative to the profile directory (with `~/` expanded against home). Precedence is explicit project `assetPacks` > project library `packs` > explicit user `assetPacks` > user library `packs`; all active packs appear alongside `core`, `trading`, `general`, and `tech` in `locus-draw assets` and `AssetRegistry.fromConfig()`. Reserved names: `core`, `trading`, `general`, `tech`, `all`. |
| `libraries` | Optional array of `{ name, path, description? }` entries pointing to a **Locus Draw Library** directory (with `library.json`, `schemaVersion: 1`), an explicit `library.json` path, or a legacy loose `.mjs`/`.md` file. Paths resolve relative to the profile directory (with `~/` supported) and project entries override user entries with the same `name`. Conventional libraries at `<project-root>/.locus/draw/library/library.json` and `~/.locus-draw/library/library.json` are auto-discovered when present (`discovery: "convention"`). Registering a structured library surfaces its `SKILL.md` guidance, component/theme exports, and bundled `packs` automatically via `locus-draw library list`, `locus-draw library show <name> --json`, `locus-draw assets`, and `AssetRegistry.fromConfig()`. Promote repeated components or theme tokens here once ≥ 2 diagrams share them (see [data vs renderer placement](../diagrams-js/modular-architecture.md)). |

Run `settings` after saving. Replace unsupported styles in older profiles with a supported value or remove the key to inherit the next preference.
The CLI reports `SETTINGS_UNREADABLE` for an unreadable file or dangling link, `SETTINGS_JSON` for malformed JSON, and `SETTINGS_INVALID` for an invalid value, key or profile object. Check the reported file and JSON Pointer.
