# Fishbone in JavaScript

## When to use it

Which groups of causes could explain slow check-in? Two cause groups for one observed effect.

## Related types

Use [PlantUML for this view](../diagrams-plantuml/type-fishbone.md) when the text notation fits the source. Check [other diagram types](../composition-types/index.md) if the reader’s question changes.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.line([[0, 0], [100, 60], [0, 120]]);
scene.arrow([[0, 60], [200, 60]]);
scene.text(210, 48, "Slow check-in");
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. The ribs are geometric lines. Move their common joint with the spine and keep the causes clear of the spine.
