# Style a PlantUML source

Choose the appearance using [settings precedence](../setup/settings.md#apply-the-skill-recommendations).
For handwritten, use `build --style handwritten` to switch transferred text to
Excalifont. Note that `--style handwritten` only changes the font—it does **not**
override PlantUML's default colors or wrapping. For `plantuml`, keep the source
styling. Use a local style include (`draw-style.iuml` or a custom `.iuml`) when
the selected appearance is `draw`, when using a custom `.iuml`, or whenever a
C4 / `<C4/C4_Sequence>` source needs Draw's high-contrast black arrows, text,
and compact label wrapping alongside `--style handwritten`. JavaScript
appearance is set in the script using the
[JavaScript style options](../diagrams-js/style.md).

## Ink and contrast

Keep primary text crisp black (`#000000`, or `#0f172a` in JS/TS). Use balanced
gray (`#52647A`) for standard arrows and lighter muted gray (`#64748B` /
`#7A8797`) for dashed lines, lifelines, boundary frames, and external systems so
the text stands out cleanly over the connectors. Standard C4-PlantUML libraries
(`<C4/C4_Context>`, `<C4/C4_Container>`, `<C4/C4_Component>`,
`<C4/C4_Sequence>`, `<C4/C4_Dynamic>`) default relation text to low-contrast
`#666666` gray; either include `draw-style.iuml` after the C4 include or set
`UpdateRelStyle("#000000", "#52647A")` explicitly.

## Semantic color restraint and soft-tint swatches

- **Color groups or roles, not individual nodes at random:** default to `draw-style.iuml`'s calm blue/slate palette (`#D9E8FA` / `#4B6F99` primary, `#EFF1F4` / `#97A4B2` external/note). Skip unrequested multi-color overrides on `< 8`-node diagrams, and omit a color legend when package/lane titles already explain the grouping.
- **Keep fills soft and ink dark:** when highlighting status or domain groups in `<style>` or stereotypes, pair light tints with darker matching borders and dark text (`#000000` / `#17375B`), never relying on color alone:

| Role / group meaning | Soft fill (`BackGroundColor`) | Border (`LineColor`) | Text (`FontColor`) |
| --- | --- | --- | --- |
| Primary / owned runtime | `#D9E8FA` *(or `#DBEAFE`)* | `#4B6F99` *(or `#5B8DB8`)* | `#17375B` |
| External / neutral / note | `#EFF1F4` *(or `#F7F8FA`)* | `#97A4B2` | `#35455B` / `#000000` |
| Added / active / healthy | `#F0FDF4` | `#087F3F` | `#000000` |
| Changed / highlighted domain | `#F5F3FF` | `#7C3AED` | `#000000` |
| Risk / warning / critical path | `#FFFBEB` | `#D97706` | `#000000` |
| Removed / blocked / error | `#FEF2F2` | `#D92027` | `#000000` |

## Copy a style beside the source

`style add` reads the saved profile, not the current request. For a one-off
override that differs from that profile, copy the selected
[Draw style file](../../assets/draw-style.iuml) or requested local `.iuml` beside
the source and include its filename. Build with `--style default` so a saved
handwritten preference does not override it. Keep the profile unchanged.

When the saved style is the selected style, use:

```sh
# Run from the project with Draw installed; diagrams is the existing source directory.
npx --no-install locus-draw style add --dir diagrams
```

The command copies the [Draw style file](../../assets/draw-style.iuml), or the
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

The bundled style sets fills, borders, crisp black text (`#000000`), balanced
gray arrows (`#52647A`), and corner radius. It adds C4 styles when a C4 library
was included first, and for `<C4/C4_Sequence>` it also widens message wrapping
(`wrapWidth 185`, `maxMessageSize 185`), adds horizontal participant margin
(`Margin 0 36`) so Excalifont labels stay clear of lifelines, keeps dashed
lifelines muted gray (`#64748B`), places `[techn]` on its own unbroken line,
formats `SHOW_INDEX()` steps as circled numbers (`①`–`㊿`, falling back to `51.`
beyond 50 or for custom strings), and numbers `Rel_Back` return arrows too. Later PlantUML settings win. In C4 a later
`UpdateElementStyle` also resets that element type's rounded corners. An
`@startdot` source uses Graphviz attributes and cannot include the Draw style
file.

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

## C4 roles and boundaries

Use `Person` for a user, `System` for the focus, `System_Ext` for an outside
system and the `Db` variants for stores. Follow [C4 ownership](../composition-types/view-conventions.md#c4-composition-and-ownership)
when selecting the include and boundary.

- [Context](type-c4-context.md) uses `<C4/C4_Context>`.
- [Containers](type-c4-container.md) uses `<C4/C4_Container>` and `System_Boundary`.
- [Components](type-c4-component.md) uses `<C4/C4_Component>` and `Container_Boundary`.
