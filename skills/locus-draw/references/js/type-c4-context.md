# C4 system context in JavaScript

## When to use it

Show a system in scope with its users and outside collaborators. Read from
the initiator through the system to the services it contacts.

## Related types

Use [C4 container](type-c4-container.md) to look inside the system. Use
[sequence](type-sequence.md) to trace calls and returns over time.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.rect(0, 0, 140, 84);
scene.text(20, 28, "Visitor");
scene.rect(220, 0, 160, 84);
scene.text(235, 28, "Permit Portal");
scene.arrow([[140, 42], [220, 42]]);
scene.text(146, 16, "Submits details", { size: 14 });
scene.write("context.excalidraw");
```

## Walk through the complete example

Read [`draw-code.mjs`](../../assets/types/c4-context/draw-code.mjs) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports the scene builder, layout tools, and geometry and binding checks. |
| 3–4 | Takes an optional output argument and seeds the scene for repeatable IDs. |
| 5–7 | Defines the canonical C4 ink, external ink, and muted connector colors. |
| 8–11 | Maps columns and rows to scene coordinates. Fractional rows offset collaborators by half a step. |
| 13 | Writes the title independently of the grid. |
| 15–30 | Draws the canonical centered C4 Person silhouette: a filled head circle above a filled rounded-shoulders polygon. |
| 32–35 | Defines an entity helper that reserves vertical room for the Person silhouette and computes the card bounds from a cell center. |
| 36–43 | Draws the rounded rectangular card frame with `c4-reference-v1` stroke, corner radius, and internal vs. external fill. |
| 44–52 | Places the optional Person silhouette at top center and stacks the centered stereotype, name, and responsibility tiers below it. |
| 53–55 | Groups the frame, optional silhouette, and labels, makes the frame the binding target, and returns geometry for checks. |
| 57 | Places the Visitor in the first column with the centered C4 Person silhouette. |
| 58 | Places the in-scope Permit Portal on the main row and names its responsibility for processing visitor permit requests. |
| 59–60 | Places the two external systems in the third column, half a step above and below the main row. |
| 62–70 | Connects frames using native bindings, an orthogonal route, a selectable source port, and a left target port. |
| 71–77 | Centers submission text in the gap and anchors upper/lower branch labels cleanly above or below their receiving segments. |
| 78–86 | Creates the label element and returns the edge with label bounds for the geometry check. |
| 88–92 | Connects Visitor to Portal, then Portal to Registry and Relay. Separate port slots keep the outbound branches distinct. |
| 93–95 | Checks card and edge geometry and valid native bindings, then writes the scene. |

## Limits

This example uses manual composition. The `c4.container` template only
models internal containers. New entities need measured widths, a free cell,
and routes and labels that clear their neighbors. The
[PlantUML pair](../plantuml/type-c4-context.md) uses C4-PlantUML's built-in
person glyph and automatic layout.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw), run the script.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/c4-context/draw-code.mjs" c4-context-js.excalidraw
```

Open `c4-context-js.excalidraw` in Excalidraw and export it as PNG.

[Source](../../assets/types/c4-context/draw-code.mjs) · [Excalidraw scene](../../assets/types/c4-context/draw-code.excalidraw)

![C4 system context example](../../assets/types/c4-context/draw-code.png)
