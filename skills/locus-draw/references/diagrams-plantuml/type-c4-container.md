# C4 container in PlantUML

## When to use it

Show deployable units and persistent stores inside one system boundary.
Put the technology on the unit and the protocol on the relationship, and apply [architecture craft](../composition-types/craft-architecture.md) for the deployability test, infrastructure disambiguation, and service I/O audit.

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

## Limits

C4 places the boundary and its contents. An optional [position adjustment](layout.md)
can move a named card but cannot move a populated boundary as a unit.
The [JavaScript pair](../diagrams-js/type-c4-container.md) manually composes the dashed boundary and the PostgreSQL cylinder. It binds the SQL connection to the grouped store.
