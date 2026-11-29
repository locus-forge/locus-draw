# Deployment in PlantUML

## When to use it

Show where software instances run. Put each artifact inside its host node
and each host inside its deployment zone. Label network connections with
the protocol and port.

## Related types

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

## Walk through the complete example

Read [`plantuml.puml`](../../assets/types/deployment/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1–2 | Opens the diagram and asks PlantUML to lay it out from left to right. |
| 4–5 | Opens the Zone A boundary and places the host `vm-a` inside it. |
| 6–8 | Places instance 1 of Orders API v2.4.1 on `vm-a` and closes the host and zone. |
| 9–10 | Opens the Zone B boundary and places the host `vm-b` inside it. |
| 11–13 | Places instance 2 of the same service version on `vm-b` and closes the host and zone. |
| 15–16 | Connects instance 1 to instance 2 over HTTPS on port 443, then ends the diagram. The aliases identify the two ends. |

## Limits

The example transfers two nested zone and host boundaries, two versioned
artifacts, and a directed connection bound to both artifacts. Zone and host
headings become regular editable text. Boundaries and contents are separate
groups in Excalidraw. Select a boundary with its contents to move them together.
The connection label is editable text beside the arrow. Reposition it if an
endpoint move takes it too far from the arrow.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw) and the
[transfer tools](../transfer.md#run-a-build), use a fresh output directory and
set `CHROMIUM_PATH` to the browser executable.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/deployment/plantuml.puml" \
  --out-dir out/deployment-plantuml --chromium "$CHROMIUM_PATH"
```

Open the generated scene in Excalidraw. The build writes the PNG beside it.
For native rendering, use the [PlantUML PNG command](../transfer.md#native-png).

[Source](../../assets/types/deployment/plantuml.puml) · [Excalidraw scene](../../assets/types/deployment/plantuml.excalidraw)

![Orders API deployment across two zones](../../assets/types/deployment/plantuml.png)
