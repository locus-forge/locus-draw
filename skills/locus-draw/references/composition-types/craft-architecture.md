# Architecture diagram craft

Use this guide alongside [C4 composition and ownership](view-conventions.md#c4-composition-and-ownership) for [architecture](index.md#architecture), high-level system, and container/component views on either the JavaScript or PlantUML route. Default to the shallowest C4 level (Context → Container → Component) that answers the reader's question.

## Hard and structural rules

- **Ground every unit in verified facts:** inspect workspace routes, entrypoints, configs, or runbooks before drawing. Never invent gateways, brokers, or stores to make a topology look symmetrical.
- **Apply the deployability test on Container views:** *"Can I deploy, restart, or scale this independently?"* Yes = container or store node; no = internal code detail (omit or move to a Component view).
- **Connect entities, never boundary frames:** draw relationships between the concrete actors, services, and stores inside or outside a dashed boundary, never to the boundary box itself.
- **Keep static dependencies single-edge per pair where required:** in [strict `c4.container`](../diagrams-js/semantic-templates.md#c4container-internal-structure) (2–6 containers, ≤ 8 unique unordered relationships), merge request/reply into one dominant dependency and trace call order in a separate [sequence](index.md#sequence) view.
- **Override C4-PlantUML's low-contrast gray labels:** after `!include <C4/...>`, include `draw-style.iuml` or set `UpdateRelStyle("#000000", "#52647A")` ([PlantUML ink and contrast](../diagrams-plantuml/style.md#ink-and-contrast)); for custom JS C4 notation, follow [standard C4 cards](../diagrams-js/style.md#standard-c4-cards).

## Disambiguating common infrastructure

| Element in source or system | How to model it in an architecture view |
| --- | --- |
| **CDN / edge cache** | Edge/gateway node when routing or caching rules matter to the question; external dependency or omit otherwise. |
| **Serverless functions** | Compute container (`service`): one node per independently deployed trigger/handler, or one grouped pool if deployed together. |
| **Incoming webhooks (e.g. Stripe)** | External system node calling your webhook receiver endpoint or enqueuing onto your inbound queue. |
| **SaaS observability / auth** | External system node (`System_Ext`); omit cross-cutting telemetry sinks unless observability is the subject. |
| **Read replicas / DB shards** | Collapse into one cylindrical datastore unless the diagram specifically explains replica lag, failover, or shard routing. |
| **Queue consumer workers** | Compute container (`service`) reading from the queue/topic—never classify a worker process as the broker itself. |
| **DB WAL / CDC replication** | Edge label (`CDC stream`) between datastore and consumer/topic, or omit unless replication mechanics are in scope. |

## Modeling and readability craft

- **Mediation smell check (ask, do not blindly ban):** pause when you see `queue -> queue` (`Kafka -> SQS`) or `gateway -> external SaaS` with no mediating worker or service—usually a consumer/adapter container is missing. Keep direct `CLI -> service`, explicit `CDC/outbox` streams, or real feedback cycles when the architecture genuinely works that way.
- **Complexity budget:** focus each open architecture view on one cohesive domain or flow with **at most ~15–20 edges**. Split larger estates by bounded context or audience.
- **Edge label grammar:** label every cross-boundary link in **1–4 words** with a source-perspective verb + object and known protocol (`Submits loan [HTTPS]`, `Appends events [Kafka]`), never vague `Uses` or `Data`.

| Avoid | Prefer | Why |
| --- | --- | --- |
| `LoanValidator` class beside `Loan API` & `PostgreSQL` | Keep `LoanValidator` inside a Component view of `Loan API` | Mixes in-process classes with deployable containers. |
| `Kafka --> SQS` with no worker | `Kafka <-- Relay Worker --> SQS` *(if a worker bridges them)* | Surfaces the deployable unit that actually moves messages. |
| `API --> Billing : Uses` | `API --> Billing : Captures charge [HTTPS]` | Names the concrete action and wire protocol. |
| 6 arrows from every service to `Datadog` | One boundary/footer note: *"All containers emit OTLP traces to Datadog"* | Preserves primary topology without cross-cutting line clutter. |

## Pre-build checklist

1. **Level consistency:** every box inside a Container boundary is an independently deployable runtime or durable store.
2. **Walk every service I/O:** inspect each internal service one by one—does it have at least one incoming trigger/input and one outgoing write, call, or return?
3. **Boundary clarity:** dashed boundaries name real runtime or ownership scopes (`Shop backend · one Node.js process`), and stores use cylinders near their writers.
4. **Protocol & verb labels:** every cross-boundary arrow carries a concise action verb (and known protocol) clear of borders and sibling lines.
5. **Edge budget:** open views stay within ~15–20 edges (or ≤ 8 on strict `c4.container`), splitting extra flows into a paired sequence or data-flow view.
6. **Contrast check:** relation text renders in crisp dark ink (`#000000` / `#0f172a`), not C4-PlantUML's default `#666666` gray.
