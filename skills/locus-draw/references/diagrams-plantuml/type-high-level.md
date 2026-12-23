# High-Level in PlantUML

## When to use it

How do orders move through a cluster from ingestion to a usable dataset? This example answers that question with native PlantUML elements. Apply [architecture craft](../composition-types/craft-architecture.md) for component granularity, mediation checks, and edge budgets.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-high-level.md)

Use a data flow for the contents of individual transfers. [Read the related syntax](type-data-flow.md).

## Minimal source

```plantuml
@startuml
node Cluster {
  component Ingest
  database Store
}
Orders --> Ingest
Ingest --> Store
Store --> Reports
@enduml
```

## Limits

This overview shows a single cluster boundary and one processing path. It does not enumerate replicas or physical hosts.
