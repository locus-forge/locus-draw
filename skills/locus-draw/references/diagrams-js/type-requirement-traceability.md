# Requirement traceability in JavaScript

## When to use it

Which requirements have implementation and verification evidence? One verified requirement and one coverage gap.

## Related types

Use [PlantUML for this view](../diagrams-plantuml/type-requirement-traceability.md) when the text notation fits the source. Check [other diagram types](../composition-types/index.md) if the reader’s question changes.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.rect(0, 0, 208, 88);
scene.text(12, 14, "R1 · save revisions");
scene.rect(300, 0, 208, 88);
scene.text(312, 14, "D1 · revision store");
scene.arrow([[208, 44], [300, 44]]);
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. Keep the verified requirement separate from the requirement with missing evidence. Recheck label space and attachment sides when the content changes. The short syntax shows two shapes. Use bound connections when nodes must move.
