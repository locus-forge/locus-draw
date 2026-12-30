# Architecture diagram craft

Use this guide alongside [C4 composition and ownership](view-conventions.md#c4-composition-and-ownership) for [architecture](index.md#architecture), high-level system, and container/component views. Use the [C4 guide](c4-review.md) to select the shallowest useful level, optional Code or a Dynamic scenario.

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
- **Find runtime and storage boundaries.** Independent deployment is a clue. A client and server can ship together yet run separately. Include an owned database schema, file store or bucket even on shared infrastructure.
- **Connect entities, never boundary frames:** draw relationships between the concrete actors, services, and stores inside or outside a dashed boundary, never to the boundary box itself.
- **Keep static dependencies single-edge per pair where required:** in [strict `c4.container`](../diagrams-js/semantic-templates.md#c4container-internal-structure) (2–6 containers, ≤ 8 unique unordered relationships), merge request/reply into one dominant dependency and trace call order in a separate [sequence](index.md#sequence) view.
- Keep labels legible against their backgrounds and follow the [standard C4 card conventions](../diagrams-js/style.md#standard-c4-cards).

## Disambiguating common infrastructure

| Element in source or system | How to model it in an architecture view |
| --- | --- |
| **CDN / edge cache** | Edge/gateway node when routing or caching rules matter to the question; external dependency or omit otherwise. |
| **Serverless functions** | Identify the execution boundary. A separately invoked function may be a container even when deployed with others. |
| **Incoming webhooks (e.g. Stripe)** | External system node calling your webhook receiver endpoint or enqueuing onto your inbound queue. |
| **SaaS observability / auth** | External system node (`System_Ext`); omit cross-cutting telemetry sinks unless observability is the subject. |
| **Read replicas / DB shards** | Collapse into one cylindrical datastore unless the diagram specifically explains replica lag, failover, or shard routing. |
| **Queue consumer workers** | Compute container (`service`) reading from the queue/topic—never classify a worker process as the broker itself. |
| **DB WAL / CDC replication** | Edge label (`CDC stream`) between datastore and consumer/topic, or omit unless replication mechanics are in scope. |

## Modeling and readability craft

- **Mediation smell check (ask, do not blindly ban):** pause when you see `queue -> queue` (`Kafka -> SQS`) or `gateway -> external SaaS` with no mediating worker or service—usually a consumer/adapter container is missing. Keep direct `CLI -> service`, explicit `CDC/outbox` streams, or real feedback cycles when the architecture genuinely works that way.
- **Scope:** keep the handoffs needed to explain one question. Shorten descriptions that repeat link labels. Keep a shared component once, near its callers.
- **Label every link** with a specific action from the source. Include the known technology between containers (`Submits loan [HTTPS]`, `Appends events [Kafka]`), never vague `Uses` or `Data`.

| Avoid | Prefer | Why |
| --- | --- | --- |
| `LoanValidator` class beside `Loan API` & `PostgreSQL` | Show the owning component in `Loan API`. Open that component in Code for the class | Mixes in-process classes with deployable containers. |
| `Kafka --> SQS` with no worker | `Kafka <-- Relay Worker --> SQS` *(if a worker bridges them)* | Surfaces the deployable unit that actually moves messages. |
| `API --> Billing : Uses` | `API --> Billing : Captures charge [HTTPS]` | Names the concrete action and wire protocol. |
| 6 arrows from every service to `Datadog` | One boundary/footer note: *"All containers emit OTLP traces to Datadog"* | Preserves primary topology without cross-cutting line clutter. |

## Pre-build checklist

1. **Level consistency:** a Container view shows runtime units and stores in one system. A Component view shows responsibilities inside one container.
2. **Check each relevant handoff:** verify the source, destination and effect. Show only documented inputs, calls, writes and returns.
3. **Boundary clarity:** dashed boundaries name real runtime or ownership scopes (`Shop backend · one Node.js process`), and stores use cylinders near their writers.
4. **Protocol & verb labels:** show an action on each link. Give container links their technology or protocol. Leave transport detail out of a general context view.
5. **Reading order:** start at the initiator and follow the main path without reversing. A return or retry needs a clear label and destination.
6. **Contrast check:** relation text renders in crisp dark ink (`#000000` / `#0f172a`).

Apply the [standalone review](c4-review.md#review-the-export) to the exported view and the series. Check the legend, grayscale and source evidence separately.
