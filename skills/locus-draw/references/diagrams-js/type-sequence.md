# Sequence in JavaScript

## When to use it

Show who sends each message, when and what comes back. For a standard
sequence, use `sequence.interaction` with `presentation: "classic"`.
Draw lays out compact print headers, dashed lifelines, one numbered caption per
message and a visible key. Keep the same notation for a requested sketch by
passing `{ style: "handwritten" }` as the second argument to `buildDiagramSpec`.

Name the operation on a `call` (the default). Draw uses a solid line with a
filled triangle. A dashed `return` points back to the caller and names the result.
Use `async` only when the sender proceeds without waiting. Its solid line ends
in an open tip. A callback is a new message. For a local action, give `from`
and `to` the same ID to draw a numbered self-loop.

Put the controlling condition in brackets on the affected message. A phase
starts a named group of consecutive rows. A note refers to its message by ID
and adds context without a second message. Verify who acts on each result.
Do not turn a returned value or a passive record into the next caller.

## Related types

For a [C4 Dynamic view](../composition-types/c4-review.md), reuse the actors of
one scenario from the static model. Use a [swimlane](type-swimlane.md) for
activity ownership or a [data flow](type-data-flow.md) for payloads and stores.

## Minimal source

This proposed interaction uses the [Notification Worker components](type-c4-component.md).
The adapter waits for gateway acceptance. The formatter sends without waiting.

```js
import { buildDiagramSpec } from "@locus-forge/locus-draw";

const result = buildDiagramSpec({
  template: "sequence.interaction",
  presentation: "classic",
  title: "Notification Worker · C4 Dynamic · Proposed text submission",
  participants: [
    { id: "job-input", name: "Job Input" },
    { id: "message-formatter", name: "Message Formatter" },
    { id: "delivery-adapter", name: "Delivery Adapter" },
    { id: "sms-gateway", name: "SMS Gateway" },
  ],
  phases: [
    { id: "prepare", beforeMessage: "format-text", label: "Prepare text" },
    { id: "submit", beforeMessage: "handoff", label: "Submit valid text" },
  ],
  messages: [
    { id: "format-text", from: "job-input", to: "message-formatter", label: "Format text" },
    { id: "check", from: "message-formatter", to: "message-formatter", label: "Check length" },
    { id: "handoff", from: "message-formatter", to: "delivery-adapter", label: "[valid] Send prepared text", kind: "async" },
    { id: "send", from: "delivery-adapter", to: "sms-gateway", label: "Submit text [HTTPS]" },
    { id: "accepted", from: "sms-gateway", to: "delivery-adapter", label: "Accepted", kind: "return" },
  ],
});
if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
for (const issue of result.diagnostics) console.warn(issue);
const { left, bottom, width } = result.scene.bounds();
result.scene.text(left, bottom + 6, "SMS = short message service   ·   HTTPS = secure web protocol",
  { width, align: "center", family: 2, size: 14, color: "#334155" });
result.scene.write("sequence.excalidraw");
```

## Limits

The [template contract](semantic-templates.md#sequenceinteraction-ordered-calls-and-returns)
allows 2–6 participants, 1–18 messages, 0–12 right-side notes and 0–8 phase dividers.
It preserves input order. Guards are visible text. Phases cannot encode alternatives,
concurrency or repetition. Omitting `presentation` keeps the older open tips,
contact dots and exchange strokes. That mode accepts only calls and returns.

Split longer traces at a real handoff. Name the outgoing state and resume
at the receiving operation with the same participant IDs. Build separate
scenarios for outcomes such as [confirm or cancel](dependency-and-sequence.md#one-dependency-two-calls).

For one larger canvas, follow [twenty messages](dependency-and-sequence.md#twenty-messages-on-one-canvas)
using manual composition with `layoutSequence`. Draw guarded frames explicitly
for `alt` (exclusive choices), `par` (independent paths) and `loop` (repeat or
exit condition). Never infer a global order from parallel rows.

Message arrows are editable and unbound. Rebuild after moving participants.
For a fixed export, run `inspectSceneQuality(result.scene, { targetDisplayWidth })`
and [read the result](../composition-types/reader-checks.md#pre-handover-checklist).
`LOW_READABILITY_SCALE` samples 1280 px. Verify the actual distribution size.
