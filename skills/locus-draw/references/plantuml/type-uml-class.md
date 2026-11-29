# UML class diagram in PlantUML

## When to use it

Show the static structure of an object model. Use separate compartments for
the class name, attributes and operations. Read the relationship type from the
line style and endpoint marker, and the multiplicity from the label at each end.

## Related types

Use an [entity relationship diagram](type-entity-relationship.md) for data keys
and cardinality. Use a [sequence diagram](type-sequence.md) for calls and
returns ordered in time.

## Minimal source

```plantuml
@startuml
skinparam classAttributeIconSize 0
skinparam nodesep 110
hide empty members
hide circle

class Order {
  - id: String
  + total(): Money
}
class ExpressOrder
class LineItem

Order <|-- ExpressOrder
Order "1\n" *-right- "1..*" LineItem
@enduml
```

## Walk through the complete example

Read [`plantuml.puml`](../../assets/types/uml-class/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1–6 | Open the diagram, keep visibility signs as text, set horizontal and vertical spacing, and hide empty compartments and classifier icons. |
| 8–11 | Give Order a private identifier and a public total operation. PlantUML puts the operation in a separate compartment. |
| 12–15 | Give ExpressOrder a protected surcharge and a public quote operation. |
| 16–19 | Give LineItem a private quantity and a public subtotal operation. |
| 20–22 | Declare Billable as an interface with a public total operation. The explicit stereotype keeps the interface recognizable when the icon is hidden. |
| 23–25 | Declare Catalog, Product and TaxService as name-only classes. |
| 27 | Put the solid inheritance link's hollow triangle at the superclass Order. |
| 28 | Use a dashed realization link with the hollow triangle at Billable. Order implements Billable. |
| 29 | Put the filled composition diamond at Order. Each LineItem belongs to one Order, and each Order contains one or more LineItems. The trailing `\n` lifts the `1` label above the diamond. |
| 30 | Draw a solid directed association to Product. A LineItem refers to one Product, and a Product can appear in zero or more LineItems. The trailing `\n` clears the arrowhead. |
| 31 | Put the hollow aggregation diamond at Catalog. Products can exist independently of the catalog. |
| 32–33 | Draw the dashed dependency from Order to TaxService and close the diagram. |

## Limits

With PlantUML 1.2026.6, the six relationships in this example stay distinguishable
by endpoint and line style. Transfer uses filled arrowheads for this example's
association and dependency. Italic interface text becomes regular editable text.
The explicit `«interface»` label and dashed realization link retain the interface
meaning. Class boxes, dividers, member text and connectors remain editable.
Multiplicity labels are separate text elements grouped with their relationship.
Check their placement after moving a class or changing the layout.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw) and the
[transfer tools](../transfer.md#run-a-build), use a fresh output directory and
set `CHROMIUM_PATH` to the browser executable.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/uml-class/plantuml.puml" \
  --out-dir out/uml-class-plantuml --chromium "$CHROMIUM_PATH"
```

Open the generated scene in Excalidraw. The build writes the PNG beside it.
Use the [native PlantUML command](../transfer.md#native-png) to compare the rendering.

[Source](../../assets/types/uml-class/plantuml.puml) · [Excalidraw scene](../../assets/types/uml-class/plantuml.excalidraw)

![UML class diagram example](../../assets/types/uml-class/plantuml.png)
