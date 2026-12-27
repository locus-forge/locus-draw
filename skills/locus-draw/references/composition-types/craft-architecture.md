# Architecture diagram craft

Use this guide alongside [C4 composition and ownership](view-conventions.md#c4-composition-and-ownership) for [architecture](index.md#architecture), high-level system, and container/component views on either the JavaScript or PlantUML route. Default to the shallowest C4 level (Context → Container → Component) that answers the reader's question.

Use one shape and one measured size for comparable components in a view.
Keep [C4 roles and boundaries](view-conventions.md#c4-composition-and-ownership)
distinct. Equal component dimensions do not dictate where the components go.

## Component changes

1. Use the current map and code where available. Before layout, trace affected
   routes by component name. Include alternate entries that share a decision,
   state owner or external effect.
2. Name the forward steps the reader asked about, from trigger through the
   changed handoff to the effect. Place these components first, each below
   the previous one. For a left-to-right [reading direction](view-conventions.md#choose-the-reading-axis),
   place each to the right. Keep each shared component once.
   - Place helpers beside their callers. If a decision enables the next step,
     show who receives the verdict. Two calls from the requester cannot show it.
   - Distinguish calls from data. Trace the result back through its handlers to
     the writer. When two effects have a required order, label it on the links
     (for example, “notify after saving”). Two arrows alone leave it unclear.
3. Add existing alternatives at their real branches and joins. Label current
   and proposed components and links, including new links between existing
   parts. Mark assumptions about ownership or placement.
4. Read the image with the proposal covered. Can you still trace each affected
   route in use today? Uncover it and point to the changed handoff and its effect.
   If the next step is hard to find, move the branch before routing again.

For example, place the scheduler above the dispatcher and the gateway below
it. A proposed retry worker enters beside the dispatcher. The gateway sends
receipts back through the dispatcher, which records them in the job ledger.

For a static inventory, show only documented dependencies. Skip the trace.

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
- **Scope:** keep the handoffs needed to explain one question. Shorten descriptions that repeat link labels. Keep a shared component once, near its callers.
- **Edge label grammar:** label every cross-boundary link in **1–4 words** with a source-perspective verb + object and known protocol (`Submits loan [HTTPS]`, `Appends events [Kafka]`), never vague `Uses` or `Data`.

| Avoid | Prefer | Why |
| --- | --- | --- |
| `LoanValidator` class beside `Loan API` & `PostgreSQL` | Keep `LoanValidator` inside a Component view of `Loan API` | Mixes in-process classes with deployable containers. |
| `Kafka --> SQS` with no worker | `Kafka <-- Relay Worker --> SQS` *(if a worker bridges them)* | Surfaces the deployable unit that actually moves messages. |
| `API --> Billing : Uses` | `API --> Billing : Captures charge [HTTPS]` | Names the concrete action and wire protocol. |
| 6 arrows from every service to `Datadog` | One boundary/footer note: *"All containers emit OTLP traces to Datadog"* | Preserves primary topology without cross-cutting line clutter. |

## Pre-build checklist

1. **Level consistency:** a Container view shows runtime units and stores in one system. A Component view shows responsibilities inside one container.
2. **Check each relevant handoff:** verify the source, destination and effect. Show only documented inputs, calls, writes and returns.
3. **Boundary clarity:** dashed boundaries name real runtime or ownership scopes (`Shop backend · one Node.js process`), and stores use cylinders near their writers.
4. **Protocol & verb labels:** every cross-boundary arrow carries a concise action verb (and known protocol) clear of borders and sibling lines.
5. **Reading order:** start at the initiator and follow the main path without reversing. A return or retry needs a clear label and destination.
6. **Contrast check:** relation text renders in crisp dark ink (`#000000` / `#0f172a`), not C4-PlantUML's default `#666666` gray.
