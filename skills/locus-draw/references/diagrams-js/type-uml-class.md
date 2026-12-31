# UML class in JavaScript

## When to use it

Show types, attributes, operations, multiplicities and inheritance.
Use a class diagram as [C4 Code](../composition-types/c4-review.md#follow-one-example)
only when it explains the implementation of one named component. For a
general class model, keep the domain scope and ordinary UML title.

## Related types

Return to the [owning component](type-c4-component.md) to see collaborators.
Use an [entity relationship diagram](type-entity-relationship.md) for keys and cardinalities or a [sequence](type-sequence.md) for calls between instances.

## Minimal source

This proposed implementation opens only Message Formatter in Notification Worker.

```js
import { Scene, layout } from "@locus-forge/locus-draw";

const scene = new Scene();
const ink = { color: "#20384D", roughness: 0, roundness: null };
const label = { family: 2, align: "center", size: 15, color: ink.color };
scene.text(0, 0, "Message Formatter · Proposed C4 Code", { ...label, width: 560, size: 20 });
function type(id, x, name, operation) {
  const box = scene.rect(x, 60, 192, 80, ink);
  box.id = id;
  const title = scene.text(x, 70, name, { ...label, width: 192 });
  const rule = scene.line([[x, 98], [x + 192, 98]], { ...ink, strokeWidth: 1 });
  const method = scene.text(x, 108, operation, { ...label, width: 192 });
  return scene.group([box, title, rule, method]).withBindingTarget(box);
}
const formatter = type("formatter", 0, "Formatter", "+ format(job)");
const template = type("template", 368, "Template", "+ render(values)");
const { arrow } = layout.connectRouted(scene, formatter, template,
  { from: "right", to: "left", bindings: true, color: ink.color, dashed: true });
arrow.roughness = 0;
scene.text(192, 70, "Calls render", { ...label, width: 176 });
scene.text(0, 164, "Key · Box = class · + = public operation · Dashed arrow = dependency",
  { ...label, width: 560, size: 14 });
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. Keep visibility markers and methods on their owning types.
Place an interface or superclass above its implementations or subclasses.
Check each label and attachment side after editing. For C4 Code,
check the selected members against the implementation and omit unrelated
members. This example illustrates a proposed design. It cannot establish
the implementation of a deployed worker.
