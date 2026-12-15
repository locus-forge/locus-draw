# C4 container in JavaScript

## When to use it

Show the runtime units and persistent stores inside one system, with
responsibilities on cards and protocols on links. Use [C4 role shapes](../composition-types/view-conventions.md#c4-composition-and-ownership) for standard notation. Keep the native database cylinder when the role is storage.

## Related types

Use [C4 context](type-c4-context.md) to put people and outside systems
in focus. Use [C4 component](type-c4-component.md) for responsibility inside
one running unit.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
const ink = { color: "#FFFFFF", family: 2, width: 186, align: "center", size: 15 };
scene.rect(0, 0, 620, 218, { dashed: true, roughness: 0, roundness: null });
scene.text(217, 12, "Library Loans\n[system]", { ...ink, color: "#444444" });
for (const [x, name, tech] of [[24, "Reader Web", "React"], [410, "Loan API", "Node.js"]]) {
  scene.rect(x, 78, 186, 112, { backgroundColor: "#2D6BA2", roughness: 0, roundness: null });
  scene.text(x, 104, "«container»\n" + name + "\n[" + tech + "]", ink);
}
scene.arrow([[210, 134], [410, 134]], { color: "#52647A", endArrowhead: "triangle" });
scene.text(217, 90, "Requests a loan\n[HTTPS]", { ...ink, color: "#111111" });
scene.write("containers.excalidraw");
```

## Limits

Manual composition keeps the boundary, role text and store silhouette under your control. For a cylinder, group a closed body, curved rim and centered text with an invisible rectangular binding target. Check the label clearance after changing the text. The [PlantUML route](../diagrams-plantuml/type-c4-container.md) lays out the boundary automatically.

For a [strict container grid](semantic-templates.md#c4container-internal-structure), use two to six internal containers. Its editable arrows are unbound and its cards have template styling. When an icon is explicitly needed on those cards, pass `AssetRegistry.bundled("tech")` and the exact bare ID `database-sql` for SQL storage. No lookup is needed.
