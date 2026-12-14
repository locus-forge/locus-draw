# DP security matrix in PlantUML

## When to use it

Which role may access each component and where is a rule missing? This example answers that question with a Salt grid with shared row and column headings.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-dp-security-matrix.md)

Use a C4 component diagram to describe the services listed on the permission axis. [Read the related syntax](type-c4-component.md).

## Minimal source

```plantuml
@startsalt
{#
Role | Ledger | Dashboard
Analyst | DENY | ALLOW
Auditor | ALLOW | No rule
}
@endsalt
```

## Limits

No rule means the policy has no entry for that pair. DENY is an explicit authorization decision.
