# C4 container in JavaScript

## When to use it

Show the runtime units and persistent stores inside one system, with
responsibilities on cards and protocols on links. Use [C4 role shapes](../composition-types/view-conventions.md#c4-composition-and-ownership) and [architecture craft](../composition-types/craft-architecture.md) for runtime boundaries, protocol labels and service I/O checks. A store can be a schema in a shared database. Keep the native database cylinder when the role is storage.

## Related types

Use [C4 context](type-c4-context.md) to put people and outside systems
in focus. Use [C4 component](type-c4-component.md) for responsibility inside
one running unit.

## Minimal source

```js
import { Scene, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 11 });
const frame = { roughness: 0, roundness: null, color: "#52647A" };
const type = { family: 2, align: "center", size: 15, color: "#111111" };
scene.text(0, 0, "Library Loans · C4 containers · Request path", { ...type, width: 708, size: 20 });
scene.rect(0, 42, 708, 190, { ...frame, dashed: true });
scene.text(0, 54, "Library Loans [system]", { ...type, width: 708 });
function app(id, x, label) {
  const box = scene.rect(x, 102, 224, 104, { ...frame, backgroundColor: "#2D6BA2" });
  box.id = id;
  const text = scene.text(x, 116, "«container»\n" + label, { ...type, width: 224, color: "#FFFFFF" });
  return scene.group([box, text]).withBindingTarget(box);
}
const web = app("reader-web", 24, "Reader Web\n[React]\nCollects loan requests");
const api = app("loan-api", 460, "Loan API\n[Node.js]\nHandles loan requests");
const { arrow } = layout.connectRouted(scene, web, api, { color: frame.color, from: "right", to: "left", bindings: true });
arrow.endArrowhead = "triangle";
arrow.roughness = 0;
scene.text(248, 122, "Requests a loan [HTTPS]", { ...type, width: 212 });
scene.text(0, 248, "Key · Dashes = system boundary · Blue box = application · Arrow = request\nAPI = application programming interface · HTTPS = secure web protocol",
  { ...type, width: 708, size: 14 });
scene.write("containers.excalidraw");
```

## Limits

Manual composition keeps the dashed system boundary, role text, bound connectors, and store silhouette under your control. For a cylinder, group a closed body, curved rim and centered text with an invisible rectangular binding target. Check the label clearance after changing the text.

The [opt-in container template](semantic-templates.md#c4container-internal-structure) accepts two to six internal containers in fixed positions. Its editable arrows are unbound, its cards omit C4 stereotypes and external collaborators, and it renders no visible key. For standalone exports using `c4.container`, append a visible key below `result.scene.bounds()` via `result.scene.text(...)`, or compose the view manually with `Scene`. When an icon is explicitly needed on those cards, pass `AssetRegistry.bundled("tech")` and the exact bare ID `database-sql` for SQL storage. No lookup is needed.
