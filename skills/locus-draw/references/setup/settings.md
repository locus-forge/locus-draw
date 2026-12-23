# Resolve Draw preferences

Run settings from the consuming project. This read-only command shows
each value and where it came from. Use that provenance to choose the method
and appearance when the request leaves them open. An explicit request takes priority.

```sh
npx --no-install locus-draw settings
# Use an explicit root for a project without Git or a command run elsewhere.
npx --no-install locus-draw settings --project .
```

## Paths and precedence

Each key is resolved independently in this order:

1. Project profile `<project-root>/.locus/locus.draw.json`. The root is the
   nearest directory with `.git` above the working directory, or the explicit
   `--project` directory. `style add` searches from its `--dir` directory.
   Draw reads the old `<project-root>/.locus-draw.json` only when the new
   profile is missing. When both exist, `profiles.project.ignoredLegacyPath`
   identifies the ignored file. Missing keys inherit from the user profile
   or defaults. Fix an invalid active profile at the reported path.
2. User profile `~/.locus-draw/settings.json`. The path is relative to the
   user's home directory.
3. Built-in CLI compatibility defaults `method: text` and `style: plantuml`.

The result reports each `value`, its `source` (`project`, `user` or
`defaults`), and the profile `path` when applicable. A custom style has an
absolute `file` field. `profiles` shows the files consulted and whether
they exist. Its `project` field is null if no project root was selected.

## Apply the skill recommendations

For each key, follow an explicit request first. Otherwise keep a value whose
`source` is `project` or `user`. When its `source` is `defaults`, recommend
`method: js` and `style: handwritten` (except when `method` is unconfigured, `plantuml` is installed, and the requested type has native PlantUML auto-layout versus manual-only JS composition—`er`, `db-schema`, `state`, `gantt`, or `uml-class`—without interactive HTML/SVG or custom JS card requirements, where PlantUML transfer with `--style handwritten` is preferred). A partial or empty profile leaves
unspecified keys eligible for these recommendations. Do not save a profile
unless the user asks to persist the choice.

| Request and configured preferences | Authoring choice |
| --- | --- |
| No request override; neither key configured | JavaScript with handwritten Excalifont *(or PlantUML transfer with `--style handwritten` for unconfigured manual-only auto-layout types when `plantuml` is available)* |
| Project sets only `method: text`; no user style | PlantUML transfer with `--style handwritten` |
| Project sets `method: js`; user sets `style: plantuml` | JavaScript with explicit sans-serif text and clean shapes; see JS/TS appearance below |
| Profile sets `method: text` and `style: plantuml` | Keep both configured choices |
| User asks for handwriting; profile sets `method: text` and `style: plantuml` | Keep text authoring; override only the style with `--style handwritten` |

The CLI does not apply these skill recommendations automatically, and JS
constructors do not read profiles. Pass the selected style when building;
see [JS/TS appearance](../diagrams-js/style.md) or
[PlantUML transfer](../diagrams-plantuml/authoring.md#run-a-build).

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
| `method` | `text` selects a PlantUML source and transfer, `js` selects programmatic composition |
| `style` | `plantuml` keeps the source's appearance, `draw` selects the bundled style, `handwritten` selects Excalifont with solid card fills, and a relative `.iuml` path selects a custom PlantUML style |
| `assetPacks` | Optional array of `{ name, path }` entries pointing to local SVG/PNG icon pack directories (with or without a `manifest.json`), such as `science`, `humanities`, or `football`. Paths resolve relative to the profile directory (with `~/` expanded against home). Precedence is explicit project `assetPacks` > project library `packs` > explicit user `assetPacks` > user library `packs`; all active packs appear alongside `core`, `trading`, `general`, and `tech` in `locus-draw assets` and `AssetRegistry.fromConfig()`. Reserved names: `core`, `trading`, `general`, `tech`, `all`. |
| `libraries` | Optional array of `{ name, path, description? }` entries pointing to a **Locus Draw Library** directory (with `library.json`, `schemaVersion: 1`), an explicit `library.json` path, or a legacy loose `.mjs`/`.md` file. Paths resolve relative to the profile directory (with `~/` supported) and project entries override user entries with the same `name`. Conventional libraries at `<project-root>/.locus/draw/library/library.json` and `~/.locus-draw/library/library.json` are auto-discovered when present (`discovery: "convention"`). Registering a structured library surfaces its `SKILL.md` guidance, component/theme exports, and bundled `packs` automatically via `locus-draw library list`, `locus-draw library show <name> --json`, `locus-draw assets`, and `AssetRegistry.fromConfig()`. Promote repeated components or theme tokens here once ≥ 2 diagrams share them (see [data vs renderer placement](../diagrams-js/modular-architecture.md)). |

Resolve a custom style path relative to the profile that sets it. When
moving a root profile into `.locus/`, update relative paths. For example,
`styles/house.iuml` becomes `../styles/house.iuml` if the style stays in the
same place. Run `settings` and check the resolved `file` after the move.

The style file's basename must work as a literal include. Avoid surrounding spaces, quotes,
control characters, `$`, `%`, `!`, URL and library forms. Inside the
basename a space is allowed.

For Handwritten, set `"style": "handwritten"` in either profile or pass
`--style handwritten` to one `build`. Both transfer and legacy builds render
the styled scene to PNG. Use `--style default` to override a saved preference
for one build. Handwritten needs no PlantUML include. Keep authored notation
samples consistent with their cards, and ArchiMate symbols and quantitative scales in their prescribed paint.
For JavaScript, pass `{ style: "handwritten" }` to `Scene` or as the options argument of `buildDiagramSpec`.

Use [style add](../diagrams-plantuml/style.md) and an include line for a configured PlantUML style;
follow that page's one-off override instructions when the request differs from
the saved style. For JS customize the script. Re-run `settings` to confirm
saved preferences. It reports `SETTINGS_UNREADABLE` for an unreadable
file or dangling link, `SETTINGS_JSON` for malformed JSON, and
`SETTINGS_INVALID` for an invalid value, key, or profile object. Check the
reported file and JSON Pointer.
