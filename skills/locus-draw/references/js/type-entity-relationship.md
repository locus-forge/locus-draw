# Entity relationship diagram in JavaScript

## When to use it

Show field names, keys and cardinalities for a small data model. Place cardinality text close to the corresponding entity for an unambiguous reading.

## Related types

Use [data flow](type-data-flow.md) for payloads moving between processes and stores. Use [C4 containers](type-c4-container.md) for the running services and data stores that implement the model.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.rect(0, 0, 108, 48);
scene.rect(292, 0, 108, 48);
scene.text(10, 12, "Member", { size: 18 });
scene.text(302, 12, "Loan", { size: 18 });
scene.line([[108, 24], [292, 24]]);
scene.text(120, 28, "1", { size: 16 });
scene.text(250, 28, "0..*", { size: 16 });
scene.write("entity-relationship.excalidraw");
```

## Walk through the complete example

Read [`draw-code.mjs`](../../assets/types/entity-relationship/draw-code.mjs) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports Scene for manual placement. |
| 3–8 | Sets the white canvas, common entity dimensions, colors and title. |
| 10–15 | Creates an entity frame, title and divider. The frame grows with the number of fields. |
| 16–20 | Writes the fields in order and groups them with their frame and title. |
| 22–25 | Places Member and Loan. Labels PK and FK identify keys and an asterisk marks each required field. |
| 27–28 | Draws the association without a direction arrow. |
| 29–32 | Labels the association and its end cardinalities, then saves the scene. |

## Limits

This is manual composition with textual cardinality. Move the line and its cardinality labels when repositioning an entity. The [PlantUML pair](../plantuml/type-entity-relationship.md) uses crow’s-foot notation.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw), run the script.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/entity-relationship/draw-code.mjs" entity-relationship-js.excalidraw
```

Open `entity-relationship-js.excalidraw` in Excalidraw and export it as PNG.

[Source](../../assets/types/entity-relationship/draw-code.mjs) · [Excalidraw scene](../../assets/types/entity-relationship/draw-code.excalidraw)

![Entity relationship diagram example](../../assets/types/entity-relationship/draw-code.png)
