# Explain what the canvas cannot

This page covers the previous Draw dialect for Locus Map and existing sources
(`--mode legacy` for `.puml`). For ordinary PlantUML, use [transfer](transfer.md).

Write the explanation in the requested diagram language. Keep code identifiers
literal. The shop examples are invented; their source paths demonstrate syntax,
not evidence for another diagram.

| Source text | Reader sees | Job |
| --- | --- | --- |
| Node label | Canvas, 1–4 words | Recognisable name |
| `LM_Tag(node, text)` or `$type` | Canvas, 1–2 words | Type or role |
| Node technology | Canvas, 1–2 short lines | Exact class, package or product |
| Node `$descr` | Canvas, short prose or `• ` bullets | One responsibility phrase or concise `• ` (`U+2022`) bullet lines, never a file path |
| `LM_Details(node, text)` | Consumer's element details | Ownership, delegation, limits, failure and relevance |
| Relation label and technology | Canvas | Action and object; evidenced protocol |
| `LM_Condition(rel, text)` | Consumer's element details | Full guard, never automatically added to the label |
| `LM_Details(rel, text)` | Consumer's element details | Payload, trigger, frequency, sync/async and failure |
| `LM_Sources(id, ...)` | Consumer's evidence/details surface | Usually 1–4 portable `path:line` citations |

Draw preserves these fields in the source and in standalone `source.map.json`.
For clickable CommonMark and citations, Locus Map displays them in its Inspector.

A file path is evidence, not a responsibility: put it in `$techn` when the reader
needs it on the card, otherwise in `LM_Sources`. A path-like `$descr` warns with
`DESCR_LOOKS_LIKE_PATH`. For concise multi-line bullets inside a card's `body` /
`$descr`, separate lines with `\n` and start each line with the Unicode bullet
`• ` (`U+2022`); Markdown list prefixes (`- `, `* `, `+ `, `1. `) are rejected
in plain-text canvas fields and belong in `LM_Details` / `details`.

## Add details when the reader needs them

A small tutorial or invented graph can use canvas labels alone. Cite only
sources actually read for a real source-backed explanation. Put essential
branches and guards on the canvas so the reader can follow the flow.

Use a raw block for new CommonMark details:

```plantuml
LM_Details(orders) <<MARKDOWN
Owns the order state and is the only writer of the `orders` table.

- delegates charging to Payments
- keeps an order `pending` until confirmation
MARKDOWN
```

Open with what the element does and why it matters. Use paragraphs, nested lists,
headings, inline code or fences when they explain a distinction. There is no
required heading template. The [language reference](plantuml.md#details-blocks)
owns the exact container, whitespace and format rules. CommonMark details are
for the consumer's Inspector, not a second canvas text tier.

Old quoted calls and comment blocks remain legacy text with a narrower grammar;
the research packet/fromPacket route also remains legacy. Do not label those
bodies CommonMark or silently change a saved body's format. Build history, hashes
and review verdicts belong in project notes rather than element descriptions.

## Nodes

Lead with what a newcomer needs to understand. Explain what this node owns,
delegates, cannot do, how an important failure affects the result, and why the
boundary matters to the question. Skip points that do not apply or lack evidence.

Weak details for Orders: "Handles orders."

Useful details: "Owns the order state and is the only writer of the orders table.
Delegates charging to Payments; it never calls the provider itself. If no payment
confirmation arrives, the order remains pending."

## Relations

State what passes and when, then explain the consequence. A label saying
"reserves stock" needs more than "Reserves the stock" in its details.

Useful details: "Orders calls Inventory.reserve(order_id, items) synchronously
after cart validation. Inventory returns a reservation id or missing items.
On timeout Orders keeps the order pending and does not request payment."

A blank line inside a details block starts a new paragraph; a repeated block or
`LM_Details(id, text)` call adds paragraphs to the same element. Do not duplicate
the canvas or fill details with generator settings, hashes or generic
Inputs/Outputs headings.

For source-backed claims, each factual sentence needs a supporting source actually read. If the guard
changes the story, also say it on the canvas, for example "on start: loads state".
Missing evidence stays unknown; a citation's valid syntax does not prove its claim.
