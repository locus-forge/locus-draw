# Attach details and sources to named PlantUML elements

Use these comment records for supporting explanations and source references
in [transfer](authoring.md). Put any guard or action the reader needs to
trace on the canvas itself. Comments leave the native diagram and the
transferred PNG unchanged.

```plantuml
@startuml
rectangle "Loan API" as loan_api
rectangle "Loan Store" as loan_store
loan_api --> loan_store : Records the loan
/' LM_Details(loan_api)
Handles **loan** requests.
See the [runbook](https://example.test/runbook).
'/
' LM_Sources(loan_api, docs/adr/0007-loans.md, src/loans/api.ts:12-80)
@enduml
```

Open and close the details block on separate lines in the same file. Draw
preserves the enclosed CommonMark, including whitespace. Keep the block
inside one include subregion and free of diagram boundary lines. Use one
`LM_Sources` line per record. A source is a portable relative path with
optional `:line` or `:start-end`. Quote a value containing a comma.
Use Markdown links in details for URLs.

Resolve names as for [position adjustments](layout.md), with the same page
rules. A name refers to the element address, such as
`library_loans.loan_api`, or a unique suffix such as `loan_api`. A visible
label is not the address. Links and unnamed Activity steps cannot carry
these records. Multiple records join in source order, with a limit of
16,384 detail characters and 16 sources per element.

## Inspect the sidecar

A page with records gets `<stem>.details.json` with `version: 1`, page
number and scene filename. Each `elements` entry has `name`, `kind`,
`sceneId` and the provided `details` (with `detailsFormat: commonmark-v1`)
or `sources`. Match `sceneId` and the full name to the scene element.
A consuming document or Inspector can display these fields. The standalone
build writes data for that consumer.

| Code | Repair |
| --- | --- |
| `DRAW_DETAILS_FORM` | Use the block and line comment forms shown above. Keep the whole details block in the same source and selected include region. |
| `DRAW_NAME_UNKNOWN`, `DRAW_NAME_AMBIGUOUS`, `DRAW_DETAILS_UNSUPPORTED` | Use a named element on the right page and qualify the name when needed |
| `DRAW_DETAILS_INVALID` | Check text, size and count limits and the syntax of the cited paths |
| `DRAW_DETAILS_UNBOUND` | Retain the source and diagnostic. The scene lacks the element and ID the sidecar would reference. |

The previous dialect's `LM_Details(...)` and `LM_Sources(...)` calls use
the [legacy language reference](../legacy/plantuml-macros.md).
