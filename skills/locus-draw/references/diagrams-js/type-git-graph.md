# Git graph in JavaScript

## When to use it

Which commits are the parents of a merge and which patch was copied? Merge parents and distinct cherry-pick provenance.

## Related types

Use [PlantUML for this view](../diagrams-plantuml/type-git-graph.md) when the text notation fits the source. Check [other diagram types](../composition-types/index.md) if the reader’s question changes.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.rect(0, 0, 208, 88);
scene.text(12, 14, "A");
scene.rect(300, 0, 208, 88);
scene.text(312, 14, "B");
scene.arrow([[208, 44], [300, 44]]);
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. Place the two branches from A on separate rows and distinguish patch P from merge M. Recheck label space and attachment sides when the content changes. The short syntax shows two shapes. Use bound connections when nodes must move.
