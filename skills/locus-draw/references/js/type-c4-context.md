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
scene.ellipse(0, 0, 94, 66);
scene.text(24, 23, "Visitor");
scene.rect(214, 0, 160, 66);
scene.text(229, 23, "Permit Portal");
scene.arrow([[94, 33], [214, 33]]);
scene.text(106, 7, "Submits details", { size: 14 });
scene.write("context.excalidraw");
```

## Walk through the complete example

Read [`draw-code.mjs`](../../assets/types/c4-context/draw-code.mjs) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports the scene builder, layout tools, and geometry and binding checks. |
| 3–4 | Takes an optional output argument and seeds the scene for repeatable IDs. |
| 5–7 | Defines a shared ink color, muted ink for external roles, and blue for the focus. |
| 8–11 | Maps columns and rows to scene coordinates. Fractional rows can offset collaborators by half a step. |
| 13 | Writes the title independently of the grid. |
| 15–18 | Defines an entity helper that computes its frame from a cell center and requested width. |
| 19–26 | Uses the portal ID to accent only the system in scope. Selects oval or rectangular frames and uses clean strokes. |
| 27–31 | Fits two centered text rows inside the frame: the name and its role. |
| 32–34 | Groups the frame and labels, makes the frame the binding target, and returns geometry for checks. |
| 36 | Places the Visitor in the first column as an oval. |
| 37 | Places the in-scope Permit Portal on the main row and names its responsibility for processing visitor permit requests. |
| 38–39 | Places the two external systems in the third column, half a step above and below the main row. |
| 41–49 | Connects frames using native bindings, an orthogonal route, a selectable source port, and a left target port. |
| 50–53 | For Portal branches, anchors the text near the destination. For the submission, centers text in the inter-card gap. Counts explicit line breaks. |
| 54–62 | Puts labels above the receiving segment, sizes them for the gap, and returns the edge with label bounds for the geometry check. |
| 64–68 | Connects Visitor to Portal, then Portal to Registry and Relay. Separate port slots keep the outbound branches distinct. |
| 69–71 | Checks card and edge geometry and valid native bindings, then writes the scene. |

## Limits

This example uses manual composition. The `c4.container` template only
models internal containers. New entities need measured widths, a free cell,
and routes and labels that clear their neighbors. The
[PlantUML pair](../plantuml/type-c4-context.md) uses a C4 person glyph and
automatic layout.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw), run the script.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/c4-context/draw-code.mjs" c4-context-js.excalidraw
```

Open `c4-context-js.excalidraw` in Excalidraw and export it as PNG.

[Source](../../assets/types/c4-context/draw-code.mjs) · [Excalidraw scene](../../assets/types/c4-context/draw-code.excalidraw)

![C4 system context example](../../assets/types/c4-context/draw-code.png)
