# Deployment in PlantUML

## When to use it

Show where software instances run. Put each artifact inside its host node
and each host inside its deployment zone. Label network connections with
the protocol and port.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-deployment.md)

Use a [C4 container diagram](type-c4-container.md) to show the applications,
data stores, and their logical relationships. Use a [sequence diagram](type-sequence.md)
to show when deployed instances exchange messages.

## Minimal source

```plantuml
@startuml
left to right direction

rectangle "Zone A" as zone_a {
  node "vm-a" as vm_a {
    artifact "Orders API v2.4.1\ninstance 1" as orders_1
  }
}
rectangle "Zone B" as zone_b {
  node "vm-b" as vm_b {
    artifact "Orders API v2.4.1\ninstance 2" as orders_2
  }
}

orders_1 --> orders_2 : HTTPS:443
@enduml
```

## Limits

The example transfers two nested zone and host boundaries, two versioned
artifacts, and a directed connection bound to both artifacts. Zone and host
headings become regular editable text. Boundaries and contents are separate
groups in Excalidraw. Select a boundary with its contents to move them together.
The connection label is editable text beside the arrow. Reposition it if an
endpoint move takes it too far from the arrow.
