# C4 container in PlantUML

## When to use it

Show deployable units and persistent stores inside one system boundary.
Put the technology on the unit and the protocol on the relationship.

## Related types

Use [system context](type-c4-context.md) to show actors and dependencies at the
system boundary. Use [C4 component](type-c4-component.md) to show modules
inside one running unit.

## Minimal source

```plantuml
@startuml
!include <C4/C4_Container>
System_Boundary(library, "Library Loans") {
  Container(web, "Reader Web", "React")
  Container(api, "Loan API", "Node.js")
}
Rel(web, api, "Requests a loan", "HTTPS")
@enduml
```

## Walk through the complete example

Read [`plantuml.puml`](../../assets/types/c4-container/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1–2 | Opens a UML diagram and loads the standard C4 container macros, including the system boundary and database container. |
| 4–6 | Titles the view, prefers left-to-right layout, and uses flat fills without shadows. |
| 7 | Overrides the container fill after loading the C4 library. |
| 8 | Overrides C4's default `#666666` gray relation labels with crisp black text and slate-gray arrows. |
| 10 | Opens the Library Loans system boundary. |
| 11 | Adds Reader Web with its React technology and interface responsibility. |
| 12 | Adds Loan API with its Node.js technology and request-handling responsibility. |
| 13 | Uses `ContainerDb` for the PostgreSQL Loan Store so its durable storage role has a cylinder shape. |
| 14 | Closes the system boundary. The three declarations above are its members. |
| 16 | Sends loan requests from the web unit to the API over HTTPS. |
| 17 | Sends database writes from the API to the store over SQL. |
| 18 | Closes the UML diagram. |

## Limits

C4 determines the geometry of the boundary and its contents. Grid placement
can address named cards but cannot move a populated boundary as a unit.
The [JavaScript pair](../js/type-c4-container.md) uses template cards, with
an explicit storage role in place of the cylinder.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw) and the [transfer tools](../transfer.md#run-a-build),
use a fresh output directory and set `CHROMIUM_PATH` to the browser executable.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/c4-container/plantuml.puml" \
  --out-dir out/c4-container-plantuml --chromium "$CHROMIUM_PATH"
```

Open the generated scene in Excalidraw. The build writes the PNG beside it.
To render it with PlantUML itself, follow [native PNG](../transfer.md#native-png) using a copy of the same source.

[Source](../../assets/types/c4-container/plantuml.puml) · [Excalidraw scene](../../assets/types/c4-container/plantuml.excalidraw)

![C4 container example](../../assets/types/c4-container/plantuml.png)
