# Resolve Draw preferences

Run settings from the consuming project. This read-only command shows
which method and appearance the agent should use when the request leaves
them open. An explicit request takes priority.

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
3. Defaults `method: text` and `style: plantuml`.

The result reports each `value`, its `source` (`project`, `user` or
`defaults`), and the profile `path` when applicable. A custom style has an
absolute `file` field. `profiles` shows the files consulted and whether
they exist. Its `project` field is null if no project root was selected.

## Choose the scope and values

Save project preferences in `.locus/locus.draw.json`. Create the directory
and file in the project as needed. If teammates share the preferences,
track the file in Git. If the repository ignores the entire `.locus/`
directory, use a contents rule such as `**/.locus/*` and add the exception
`!/.locus/locus.draw.json`.

Use strict JSON with the optional keys `method` and `style`. Remove a key to
inherit its value from the next level.

```json
{
  "method": "text",
  "style": "draw"
}
```

| Key | Values and effect |
| --- | --- |
| `method` | `text` selects a PlantUML source and transfer, `js` selects programmatic composition |
| `style` | `plantuml` keeps the source's appearance, `draw` selects the bundled style, `handwritten` selects Excalifont and card hatching in the editable scene, and a relative `.iuml` path selects a custom PlantUML style |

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

Use [style add](style.md) and an include line to apply the selected style
to PlantUML. For JS customize the script. Re-run `settings` to confirm
saved preferences. It reports `SETTINGS_UNREADABLE` for an unreadable
file or dangling link, `SETTINGS_JSON` for malformed JSON, and
`SETTINGS_INVALID` for an invalid value, key, or profile object. Check the
reported file and JSON Pointer.
