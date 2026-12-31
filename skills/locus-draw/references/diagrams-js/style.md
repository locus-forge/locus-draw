# Style a JavaScript scene

Resolve the style using [settings precedence](../setup/settings.md#apply-the-skill-recommendations).
For ordinary C4 and sequence requests, keep the [C4 roles](#standard-c4-cards)
or [classic sequence](type-sequence.md) and use print labels. Honor an explicit
hand-drawn request or configured style, keeping the message marks intact.
For other drawings without a style preference, use handwritten Excalifont.

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene({ style: "handwritten" });
```

For a template, pass `buildDiagramSpec(spec, { style: "handwritten" })`.
Pass the selected style to the constructor. The preset uses Excalifont and preserves
the drawing's fills. Constructors do not read
profiles. `style: "default"` disables the preset but does not select a plain
font: `scene.text()` still defaults to Excalifont. For a configured or requested
plain appearance, use `style: "default"`, pass `family: 2` to every text call,
and use clean shapes as described below. If a template fixes its own typography,
use `Scene` composition to honor the font choice before measuring the layout.

With `Scene`, choose typography, card appearance and connector appearance
independently. Use one set of settings for the diagram and override individual
elements where their role calls for it. Keep the node IDs and edge directions.

| What to style | How |
| --- | --- |
| Text | Pass `family: EXCALIFONT` to `scene.text()` for Excalidraw's hand-drawn typeface, `family: 2` for sans serif, or `family: 3` (`MONOSPACE`) for code, paths, IDs, and formulas (preserved even on `style: "handwritten"` scenes). Pass `textRole: "title"` for custom HTML/SVG headings (`font-weight: 600`). |
| Card | Prefer `nodeCard()` for text cards and adjust `card.frame` (`backgroundColor`, `strokeColor`, `roughness`) or pass semantic `color` roles (`"default"`, `"added"`, `"changed"`, `"removed"`, `"risk"`, `"note"`, `"external"`). For custom frames, pass `color`, `strokeWidth`, `dashed`, `backgroundColor`, `roughness`, and `cornerRadius` to `scene.rect()`. |
| Connector | Pass `color`, `strokeWidth`, `dashed`, and the desired `path` to `layout.connectRouted()`. Set `roughness` on the returned `arrow`. Use dashes consistently where they indicate a different kind of relation. |

**Readable scale.** For fixed document images, 950–1400 px width with
26–34 px titles, 18–22 px card titles, 15–18 px body text and 14–15 px edge labels
is a starting point.
Check the actual display size; change spacing/type or stack sections only when
that preserves the request, and agree a required split. For a pannable canvas,
keep text readable at working zoom and let the canvas grow in both dimensions
without stacking or splitting requested adjacent groups.

For crisp lines, start with clean strokes (`roughness = 0`)
and the [visual grammar of the view](../composition-types/view-conventions.md). Excalifont can change the
typeface while preserving the shapes and layout. On custom C4 cards, use
`scene.text()` with `align: "center"` and the measured inner card width.
Use [the layout connectors](layout.md#connections-and-routing) for
soft connectors by default: straight runs, shallow curves between clear offset
ports, and softly rounded bends on orthogonal corridors and tree forks
(`layout.tree`, `layout.horizontalTree`, `layout.indentedTree`).
For a manual return, give `scene.arrow()` the square turns in travel order.
Draw softens each bend locally. Reserve `roundness: { type: 2 }` for a spline
through the points. A long segment can pull that curve past a short turn.

## Semantic color restraint and soft-tint swatches

- **Color groups or semantic roles, not every individual node:** default to Draw's monotone blue/slate hierarchy (`color: "default"` / `"note"` / `"external"`). Skip unrequested multi-color accents on `< 8`-node diagrams; *if every node has its own color, color carries no meaning*.
- **Soft fills + darker strokes + crisp dark text:** keep body copy dark (`#0f172a` / `#1e293b`) over light soft-tint fills paired with matching darker borders. Never encode a distinction by color alone—pair color with a badge, border style, or section header, and include the [C4 key](../composition-types/c4-review.md#review-the-export) even when group titles repeat a role.

| Semantic role (`ColorRole`) | Soft fill (`backgroundColor`) | Stroke / title (`color`) | Body ink | Typical group / status use |
| --- | --- | --- | --- | --- |
| `"default"` | `#eff6ff` *(or `#e7f1fc`)* | `#0b1fb3` *(or `#245c96`)* | `#1e293b` | Primary owned services, active steps, core tables |
| `"note"` / `"external"` | `#f8fafc` | `#475569` / `#64748b` | `#1e293b` | External systems, annotations, lookup/audit tables |
| `"added"` | `#f0fdf4` | `#087f3f` | `#1e293b` | New components, terminal success, completed states |
| `"changed"` | `#f5f3ff` | `#7c3aed` | `#1e293b` | Modified paths, highlighted domain cluster |
| `"risk"` | `#fffbeb` | `#d97706` | `#1e293b` | Critical-path bottlenecks, pending approvals, warnings |
| `"removed"` | `#fef2f2` | `#d92027` | `#1e293b` | Breaking/removed elements, blocked work, error states |

## Standard C4 cards

For a [C4 view](../composition-types/view-conventions.md#c4-composition-and-ownership),
compose cards manually to control the roles, store cylinders and boundaries.
Use clean strokes, square corners and centered print labels (`family: 2`). Preserve a supplied palette. Otherwise use
dark blue people with centered silhouettes, blue systems and containers, light
blue components and slate external systems. Center each boundary name above
its scope. Connect the actual entities across boundaries. The
[opt-in container template](semantic-templates.md#c4container-internal-structure)
has its own palette and unbound arrows.

These are Draw defaults. Keep a supplied `c4-reference-v1` application profile when updating that model. A profile is not a `Scene` or template field.

Use one size for the components in each C4 view.

1. Measure the names and short responsibilities at one readable font size.
   Choose one width, wrap at that width and use the tallest required content
   plus padding for the shared height. Trim repetition before enlarging all cards.
2. Reuse the same rectangular frame dimensions for every component. Set status
   with text and a visual cue. For extra connections, move ports or neighbors.
3. Compare the component frames in the saved scene. Width and height must match.
   Inspect the longest label and the path separately.
