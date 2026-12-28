# Data model and schema craft

Use this guide for logical [ER / data models](index.md#er) (entities, relationships, and business keys) and physical [database schemas](index.md#db-schema) (concrete column types, composite PKs/FKs, and indexes). See the JavaScript examples for [entity relationships](../diagrams-js/type-entity-relationship.md) and [database schemas](../diagrams-js/type-db-schema.md).

## Hard and structural rules

- **Ground in real migrations or models:** read actual SQL migrations, Prisma/Drizzle/ORM schemas, or OpenAPI models when present; never invent columns or join tables.
- **Relationships first, attributes second:** settle entity boundaries, join tables, and cardinalities before adding non-key columns.
- **Always mark keys explicitly:** annotate every primary, foreign, and unique key (`PK`, `FK`, `UK`, and composite `PK, FK`), keeping `INDEX (...)` rows distinct from column keys.
- **Hold one consistent type vocabulary per diagram:** use SQL types (`UUID`, `TEXT`, `TIMESTAMPTZ`, `INTEGER`) on physical schemas or domain types (`UUID`, `String`, `Date`, `Money`) on logical ERDs—never mix `VARCHAR`, `String`, and `string` in the same drawing.

## Cardinality and key conventions

Place multiplicities (`1`, `0..1`, `0..*`, `1..*`) immediately beside the
entity frame they describe. Use connectors without arrowheads (`endArrowhead: null`).
If you use crow’s-foot symbols, read the mark nearest to each entity.

| End labels | Meaning from left to right | Example or constraint |
| --- | --- | --- |
| `1` … `1` | Exactly one A to exactly one B | Both sides are required |
| `1` … `0..1` | Exactly one A to zero or one B | B extends A optionally |
| `1` … `0..*` | One A to zero or more B | A customer can have no orders |
| `1` … `1..*` | One A to one or more B | An order must have at least one line item |
| `0..*` … `0..*` | Zero or more A to zero or more B | Show the join entity in a physical schema |
| `1..*` … `1..*` | One or more A to one or more B | Both sides require at least one association |

- **Identifying links.** Use a solid line when the parent key forms part of the child’s primary key. Use a dashed line (`dashed: true`) for non-identifying links. Show optionality separately in the multiplicity.
- **Relationship verbs:** label every relationship with a **1–3 word verb phrase** from the source/parent perspective (`borrows`, `contains`, `billed to`), dropping articles.

## Attributes, domains, and density

- **Trim to 5–10 load-bearing columns per entity:** include `PK`s, `FK`s, status/enum discriminators, and columns relevant to the reader's question. Full 35-column DDL belongs in migration files, not on a canvas. You may mix detailed core entities with header-only neighbor entities (`ExternalAccount`) to show context cleanly.
- **Terse inline column notes:** add short suffixes for constraints that change queries (`nullable`, `soft-deleted`, `pending | paid | refunded`, `INDEX (account_id, placed_on)`).
- **One diagram per bounded context (~15–20 entities max):** split 30+ table schemas into focused domain views (e.g. *Identity*, *Catalog*, *Billing*), repeating only shared boundary entities (`Account`). Group or soft-tint entity roles (core, junction, lookup, audit) at the group/role level rather than painting every table a different color.

| Avoid | Prefer | Why |
| --- | --- | --- |
| Dumping all 32 columns (`created_by_ip`, `updated_at`, …) | 5–8 key, foreign-key, and domain-critical columns | Keeps tables readable and aspect ratios balanced. |
| Mixing `varchar(255)`, `String`, and `text` across tables | One consistent SQL or logical type set everywhere | Eliminates visual noise and false distinctions. |
| Unlabeled many-to-many link between `User` and `Org` on a physical schema | Explicit `Membership` join table (`user_id PK,FK`, `org_id PK,FK`, `role`) | Exposes where composite keys and link attributes live. |
| Solid line for an optional `referred_by_id` self-FK | Dashed line (`dashed: true`) labeled `refers` (`0..1` / `0..*`) | Distinguishes weak optional links from ownership. |

## Pre-build checklist

1. **Key completeness:** every detailed entity marks `PK` (including composite parts) and every relationship column marks `FK`.
2. **Cardinality precision:** zero raw many-to-many lines on physical DB schemas where a join table exists in storage, and JS text labels sit next to their owning entity.
3. **Solid vs dashed check:** identifying links use solid strokes. Non-identifying associations use dashed strokes.
4. **Verb labels:** every association carries a 1–3 word verb phrase clear of entity borders and multiplicity marks.
5. **Type & badge consistency:** column types and key markers (`PK`, `FK`, `UK`) use identical casing and order across all tables.
6. **Column & entity budget:** each table shows `≤ 10` load-bearing columns (`family: 3` monospace in JS cards) and the view stays within `~15–20` entities for one bounded context.
