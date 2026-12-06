# C4 component in PlantUML

## When to use it

Show how components divide responsibility inside a container and how that
container sits inside its system. Put outside dependencies beyond the
system boundary.

## Related types

Use [C4 container](type-c4-container.md) for separate deployments. Use
[sequence](type-sequence.md) when the reader needs the timing or repeated
messages between the parts.

## Minimal source

```plantuml
@startuml
!include <C4/C4_Component>
System_Boundary(notifications, "Notification Service") {
  Container_Boundary(worker, "Notification Worker") {
    Component(adapter, "Delivery Adapter", "", "Sends content")
  }
}
System_Ext(gateway, "SMS Gateway")
Rel(adapter, gateway, "Sends content", "HTTPS")
@enduml
```

## Walk through the complete example

Read [`plantuml.puml`](../../assets/types/c4-component/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1–2 | Opens a UML diagram and loads C4's component library and boundary helpers. |
| 4–6 | Titles the delivery story, favors left-to-right reading, and disables shadows. |
| 7 | Gives outside systems a muted fill. |
| 8 | Overrides C4's default `#666666` gray relation labels with crisp black text and slate-gray arrows. |
| 10–11 | Opens the system boundary and nests the running worker inside it. |
| 12 | Names Job Input and gives it the ingress responsibility. An empty technology slot keeps the description in the fourth argument. |
| 13 | Gives Message Formatter the content preparation responsibility. |
| 14 | Gives Delivery Adapter the outbound responsibility. |
| 15–17 | Closes both boundaries before declaring the external SMS Gateway. |
| 19 | Routes the input message to the formatter. |
| 20 | Passes prepared content from the formatter to the adapter. |
| 21 | Crosses both boundaries from Delivery Adapter to SMS Gateway over HTTPS. |
| 22 | Closes the diagram. |

## Limits

Only include technology you can name accurately. For placement, use the
individual aliases from the [grid sidecar](../placement.md). These are C4
responsibility boundaries. The [JavaScript pair](../js/type-c4-component.md)
fits both frames around the measured cards and uses shorter edge captions.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw) and the [transfer tools](../transfer.md#run-a-build),
use a fresh output directory and set `CHROMIUM_PATH` to the browser executable.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/c4-component/plantuml.puml" \
  --out-dir out/c4-component-plantuml --chromium "$CHROMIUM_PATH"
```

Open the generated scene in Excalidraw. The build writes the PNG beside it.
To render it with PlantUML itself, follow [native PNG](../transfer.md#native-png) using a copy of the same source.

[Source](../../assets/types/c4-component/plantuml.puml) · [Excalidraw scene](../../assets/types/c4-component/plantuml.excalidraw)

![C4 component example](../../assets/types/c4-component/plantuml.png)
