# Dependency graph in JavaScript

## When to use it

Which libraries share a dependency and where is the build cycle? Directed graph with fan-in and a cycle.

## Related types

Use [PlantUML for this view](../diagrams-plantuml/type-dependency.md) when the text notation fits the source. Check [other diagram types](../composition-types/index.md) if the reader’s question changes.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.rect(0, 0, 208, 88);
scene.text(12, 14, "App");
scene.rect(300, 0, 208, 88);
scene.text(312, 14, "Parser");
scene.arrow([[208, 44], [300, 44]]);
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. Keep App and Tests as independent callers of Parser. Recheck label space and attachment sides when the content changes. The short syntax shows two shapes. Use bound connections when nodes must move.
