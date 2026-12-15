# Event modeling in JavaScript

## When to use it

How does a user command become a stored event and a read model? One command, event and read model.

## Related types

Use [PlantUML for this view](../diagrams-plantuml/type-event-modeling.md) when the text notation fits the source. Check [other diagram types](../composition-types/index.md) if the reader’s question changes.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.text(0, 0, "Editor");
scene.text(300, 0, "Command handler");
scene.arrow([[32, 70], [370, 70]]);
scene.text(100, 36, "Rename document");
scene.write("diagram.excalidraw");
```

## Limits

The sequence template orders messages. It does not validate event delivery or persistence. Keep command and event names distinct.
