# DP security matrix in PlantUML

## When to use it

Which role may access each component and where is a rule missing? This example answers that question with a Salt grid with shared row and column headings.

## Related types

Use a C4 component diagram to describe the services listed on the permission axis. [View the related example](type-c4-component.md).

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

## Walk through the complete example

Read the [complete source](../../assets/types/dp-security-matrix/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the Salt source. |
| 2–3 | Use labeled rows and columns to preserve both dimensions of each policy decision. |
| 4 | Put component names across the top. |
| 5–6 | Use explicit text for allow, deny and missing rules so color is redundant. |
| 7 | Close the access table. |
| 8 | Close the source. |

## Limits

No rule means the policy has no entry for that pair. DENY is an explicit authorization decision.

## Run the example

Install the [transfer tools](../transfer.md#run-a-build), set `CHROMIUM_PATH`, and use a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/dp-security-matrix/plantuml.puml" \
  --out-dir out/dp-security-matrix-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/dp-security-matrix/plantuml.puml) · [Editable scene](../../assets/types/dp-security-matrix/plantuml.excalidraw)

![DP security matrix example](../../assets/types/dp-security-matrix/plantuml.png)
