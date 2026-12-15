# SBGN in JavaScript

## When to use it

Which pool is consumed, what is produced, and which factor modulates this step? Process-description fragment with three arc roles.

## Related types

Use [PlantUML for this view](../diagrams-plantuml/type-sbgn.md) when the text notation fits the source. Check [other diagram types](../composition-types/index.md) if the reader’s question changes.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.rect(0, 0, 208, 88);
scene.text(12, 14, "Pool A");
scene.rect(300, 0, 208, 88);
scene.text(312, 14, "Pool B");
scene.arrow([[208, 44], [300, 44]]);
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. Keep the process square between abstract pools and put the modulator above it. Recheck label space and attachment sides when the content changes. The short syntax shows two shapes. Use bound connections when nodes must move.
