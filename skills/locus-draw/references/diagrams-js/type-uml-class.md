# UML class in JavaScript

## When to use it

How do attributes, operations, ownership and inheritance differ? Class compartments, multiplicities and six relationship kinds.

## Related types

Use [PlantUML for this view](../diagrams-plantuml/type-uml-class.md) when the text notation fits the source. Check [other diagram types](../composition-types/index.md) if the reader’s question changes.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.rect(0, 0, 208, 88);
scene.text(12, 14, "Order\n− id: String\n+ total(): Money");
scene.rect(300, 0, 208, 88);
scene.text(312, 14, "LineItem\n− quantity: Integer\n+ subtotal(): Money");
scene.arrow([[208, 44], [300, 44]]);
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. Keep visibility markers and methods on their owning types. Separate the interface, superclass and subclass vertically. Recheck label space and attachment sides when the content changes. The short syntax shows two shapes. Use bound connections when nodes must move.
