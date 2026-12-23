# State machine craft

Use this guide when modeling how **one subject** (an order, subscription, review, connection, or job) changes state over its lifetime ([state machine](index.md#state)). Use a [flowchart](index.md#flowchart) instead for stateless activity steps across actors, or [sequence](index.md#sequence) for message exchanges between multiple participants. When `method` is unconfigured (`source: defaults`), `plantuml` is installed, and neither interactive HTML/SVG nor custom JS card design is needed, prefer [PlantUML state transfer](../diagrams-plantuml/type-state-machine.md) for automatic layout of composites and loops; use [JavaScript](../diagrams-js/type-state-machine.md) for `t3-html` views, bound custom cards, or PlantUML-free environments.

## Hard and structural rules

- **States are nouns/conditions; transitions are events + optional `[guard]`:** name states as stable conditions (`Draft`, `In review`, `Active`, `Suspended`, `Published`)—never imperative actions (`Validate form`, `Send email`). Format transition labels in 1–3 words as `Event` or `Event [guard]` (`Submit`, `Approve [checks passed]`, `Timeout [30s]`).
- **Always mark explicit entry `[*] -->`:** show where the lifecycle starts (multiple initial entry paths such as `[*] --> Draft` and `[*] --> Imported` are valid when real).
- **Omit terminal `--> [*]` on perpetual machines:** add exit markers only for genuinely terminal states (`Archived`, `Completed`). Long-lived daemons, circuit breakers (`Closed` ↔ `Open` ↔ `HalfOpen`), and recurring sessions have no end marker.
- **Never duplicate a state to reduce arrow fan-in:** unlike cross-cutting notes, duplicating `Failed` or `Cancelled` into two boxes breaks state identity. Handle high-fan-in failure/cancel transitions by wrapping the active steps in a **composite superstate** (`Active --> Failed : fatal error`) or splitting coarse lifecycle from nested substate detail.

## Naming, composites, and fan-in

- **Composite states & concurrent regions:** group **3+ substates** that share a common outer transition or phase into a composite state (**never composite a pair**), keep nesting **≤ 2 levels**, give composites with internal transitions their own inner `[*]`, and connect high-level transitions to the **outer composite boundary** rather than reaching across into another composite's nested internals. In PlantUML, use `--` inside a composite state when orthogonal regions run concurrently (e.g. `Reading` `--` `Writing`).
- **Forward vs return & self-transitions:** route backward/reopen transitions on a distinct outer corridor (`path: "outer"` or `dashed: true` in JS) so they never overlap forward arrows, and verify self-transitions (`Active --> Active : heartbeat`) have clear label room.
- **Pseudo-state restraint:** reserve `<<choice>>` (point guard split) and `<<fork>>`/`<<join>>` (parallel state bars) for genuine UML state semantics; for non-UML audiences, simple guarded transitions (`[approved]` / `[rejected]`) read faster.
- **Complexity cap & role tinting:** cap one diagram at **~15–20 states** (zoom a complex composite into a second diagram). When using color, soft-tint state categories consistently (e.g. neutral initial/draft, blue active, green terminal success, red/amber terminal error/blocked) rather than coloring every state differently.

| Avoid | Prefer | Why |
| --- | --- | --- |
| State named `Charge card` or `Send receipt` | State `Payment pending` —`charge succeeded`→ `Paid` | Separates resting state from the transition event. |
| Two separate `Failed` boxes to avoid crossing lines | One `Processing` composite state with one outer arrow to `Failed` | Preserves 1:1 state identity while cutting 6 failure arrows to 1. |
| Adding `Closed --> [*]` on a connection-pool breaker | Perpetual cycle `Closed` ↔ `Open` ↔ `HalfOpen` with initial `[*]` only | A circuit breaker never terminates during runtime. |
| Wiring `Checkout.Verify` directly to `Fulfillment.Pack` | Transition between outer `Checkout` and `Fulfillment` boundaries | Preserves composite encapsulation and prevents cross-box spaghetti. |

## Pre-build checklist

1. **Single subject:** every state belongs to the same entity or protocol lifecycle (no mixed actor tasks).
2. **Grammar check:** every state name is a noun/adjective condition and every transition names its triggering event (plus `[guard]` where conditional).
3. **Entry & reachability:** at least one explicit `[*] -->` entry exists, every state is reachable, and every non-terminal state has an outgoing path (no unintended deadlocks).
4. **Terminal honesty:** `--> [*]` appears only on truly terminal states, never forced onto perpetual cycles.
5. **Composite & fan-in discipline:** composites enclose `3+` substates at `≤ 2` nesting levels, zero states are duplicated, and return/self-loop labels clear their frames.
6. **State budget:** total states stay within `~15–20` on one canvas.
