# Style a PlantUML source

Choose the appearance using [settings precedence](settings.md#apply-the-skill-recommendations).
For handwritten, use `build --style handwritten`; no style include is needed.
For `plantuml`, keep the source styling. Use a local style include when the
selected appearance is `draw` or a custom `.iuml`. JavaScript appearance is set in the script
using the [JS/TS authoring API](javascript-authoring.md).

## Copy a style beside the source

`style add` reads the saved profile, not the current request. For a one-off
override that differs from that profile, copy the selected
[Draw style file](../assets/draw-style.iuml) or requested local `.iuml` beside
the source and include its filename. Build with `--style default` so a saved
handwritten preference does not override it. Keep the profile unchanged.

When the saved style is the selected style, use:

```sh
# Run from the project with Draw installed; diagrams is the existing source directory.
npx --no-install locus-draw style add --dir diagrams
```

The command copies the [Draw style file](../assets/draw-style.iuml), or the
custom `.iuml` named by the effective settings, and prints `file`, `include`,
`style`, `from` and `copied`. An explicit `style add` with `style: plantuml`
copies Draw's style too. Use `--project` if the source directory is outside
the project that owns the profile.

Paste the returned `include` line after the diagram start and any standard
library include. Build the same source with native PlantUML or with Draw.

```plantuml
@startuml
!include <C4/C4_Context>
!include draw-style.iuml
Person(visitor, "Visitor")
System(portal, "Permit Portal")
Rel(visitor, portal, "Submits details")
@enduml
```

The bundled style sets fills, borders, text colors, and corner radius. It
adds C4 styles when a C4 library was included first. Later PlantUML settings
win. In C4 a later `UpdateElementStyle` also resets that element type's rounded
corners. An `@startdot` source uses Graphviz attributes and cannot include
the Draw style file.

PlantUML styles must be referenced by the source; the handwritten preset is
applied to the transferred scene. If a copy is already
there and identical, `style add` reports `copied: false`. `STYLE_EXISTS`
means the destination has different content or is a non-file.
`STYLE_LINK` means `--dir` is a symbolic link. Pass the real directory.
`STYLE_MISSING` means the selected file could not be read.

## Check the appearance in the scene

Transfer preserves supported fills, strokes, line widths, dashes, text colors
and sizes. Rounded rectangles remain editable rectangles with their arrow
bindings. Excalidraw uses one corner radius and caps it at one quarter of
the shorter side. If it differs from the SVG, `TRANSFER_SIMPLIFIED_CORNER_RADIUS`
identifies the rectangle and reports the source and rendered radii in scene units.
Text remains editable. Bold and italic render
as regular text. The affected page reports `TRANSFER_SIMPLIFIED_BOLD` or
`TRANSFER_SIMPLIFIED_ITALIC` for each style it loses. With the default build
style, non-monospaced fonts map to Helvetica; handwritten uses Excalifont.
Inspect the PNG at the target scale if typography or wrapping is important.
