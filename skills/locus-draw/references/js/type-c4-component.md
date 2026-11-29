# C4 component in JavaScript

## When to use it

Show how components collaborate within a running container and where that
container sits in its system. Give each component a short responsibility
and place external dependencies beyond the system boundary.

## Related types

Use [C4 container](type-c4-container.md) for runtime units of a system. Use
[sequence](type-sequence.md) when successive messages or returns carry the
meaning.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.rect(-20, -34, 280, 184);
scene.text(-8, -26, "Notification Service");
scene.rect(0, 0, 240, 130, { dashed: true });
scene.text(12, 10, "Notification Worker");
scene.rect(15, 52, 200, 56);
scene.text(25, 69, "Delivery Adapter");
scene.rect(320, 52, 160, 56);
scene.text(333, 69, "SMS Gateway");
scene.arrow([[215, 80], [320, 80]]);
scene.text(251, 55, "HTTPS", { size: 14 });
scene.write("components.excalidraw");
```

## Walk through the complete example

Read [`draw-code.mjs`](../../assets/types/c4-component/draw-code.mjs) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports manual scene composition, measured cards, and checks. |
| 3–9 | Sets the output, repeatable seed, palette, and a grid with a shared centerline. |
| 11 | Writes the delivery story's title. |
| 13–17 | Builds a node card with a stable ID and a measured responsibility row under its title. |
| 18–20 | Centers the requested card width on its column and reserves inner padding. |
| 21–26 | Sets fitting rules for the single-line title and rejects an overflow in strict mode. |
| 27–28 | Centers the measured block on the row and refreshes its bounds after moving it. |
| 29–35 | Distinguishes external frames, uses clean strokes and sans serif text, and mutes the responsibility row. |
| 37–40 | Places Job Input, Message Formatter, Delivery Adapter and the external SMS Gateway in reading order. |
| 42–48 | Fits the worker boundary around only the first three blocks, with a title and padding. Disables grouping so the nested cards remain independently selectable. |
| 49–51 | Makes the boundary dashed and clean and gives its label the shared font. |
| 53–61 | Fits the outer service boundary around the worker panel. Gives it a solid stroke to distinguish the two levels and leaves the gateway outside. |
| 63–68 | Connects aligned cards with a straight arrow from right to left ports. |
| 69–75 | Sets short captions and their local clearance, shifts the label when asked, and binds the ends. |
| 76–79 | Styles the resulting arrow and label and returns the measured geometry for checks. |
| 81–85 | Shows the two internal handoffs and the HTTPS call across both boundaries. |
| 86–88 | Checks card and link geometry and native bindings before saving the scene. |

## Limits

This is manual composition. The fits, ports, and label widths were chosen
for these card texts. Inspect them again when changing the content. The
[PlantUML pair](../plantuml/type-c4-component.md) uses nested C4 boundaries
and renders the roles and protocol with C4's type and technology labels.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw), run the script.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/c4-component/draw-code.mjs" c4-component-js.excalidraw
```

Open `c4-component-js.excalidraw` in Excalidraw and export it as PNG.

[Source](../../assets/types/c4-component/draw-code.mjs) · [Excalidraw scene](../../assets/types/c4-component/draw-code.excalidraw)

![C4 component example](../../assets/types/c4-component/draw-code.png)
