# C4 container in JavaScript

## When to use it

Show the runtime units and persistent stores inside one system, with
responsibilities on cards and protocols on links. Use [C4 role shapes](../composition-types/view-conventions.md#c4-composition-and-ownership) and [architecture craft](../composition-types/craft-architecture.md) for deployability boundaries, protocol labels, and service I/O checks. Keep the native database cylinder when the role is storage.

## Related types

Use [C4 context](type-c4-context.md) to put people and outside systems
in focus. Use [C4 component](type-c4-component.md) for responsibility inside
one running unit.

## Minimal source

```js
import { Scene, layout, nodeCard } from "@locus-forge/locus-draw";

const scene = new Scene({ style: "handwritten", seed: 11 });
const web = nodeCard(scene, {
  id: "reader-web", title: "Reader Web", badge: "Container: React",
  bullets: ["Provides the loan request UI"], x: 56, y: 108, width: 244,
});
const api = nodeCard(scene, {
  id: "loan-api", title: "Loan API", badge: "Container: Node.js",
  bullets: ["Validates and records loans"], x: 468, y: 108, width: 244,
});
layout.section(scene, {
  title: "Library Loans [System]", x: 24, y: 24, padding: 28,
  dashed: true, color: "#64748b", group: false, children: [web.block, api.block],
});
layout.connectRouted(scene, web.block, api.block, {
  from: "right", to: "left", label: "Requests a loan [HTTPS]", bindings: true,
});
scene.write("containers.excalidraw");
```

## Limits

Manual composition keeps the dashed system boundary, role text, bound connectors, and store silhouette under your control. For a cylinder, group a closed body, curved rim and centered text with an invisible rectangular binding target. Check the label clearance after changing the text. The [PlantUML route](../diagrams-plantuml/type-c4-container.md) lays out the boundary automatically.

The [opt-in container template](semantic-templates.md#c4container-internal-structure) accepts two to six internal containers in fixed positions. Its editable arrows are unbound and its cards have template styling. When an icon is explicitly needed on those cards, pass `AssetRegistry.bundled("tech")` and the exact bare ID `database-sql` for SQL storage. No lookup is needed.
