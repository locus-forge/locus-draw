# Wardley map in JavaScript

## When to use it

Where is each dependency on the value chain, and which capability is evolving? Four evolution stages and one planned move.

## Related types

Use a [dependency graph](type-dependency.md) when the links matter independently of component maturity.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.line([[0, 20], [128, 100], [246, 168]]);
scene.arrow([[128, 100], [228, 100]], { dashed: true });
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. Connect the four dependencies and distinguish the planned move of Ranking with a dashed arrow. Positions are qualitative. Recalculate label positions if the domain changes.
