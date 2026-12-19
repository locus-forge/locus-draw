import type { PointTuple } from "../bounds.js";
import type { NormalizedSequenceMessageSpec } from "./sequence.js";

// Excalidraw sizes an open tip at half the last segment, up to 25 units.
// Pair 32-unit insets to get a 16-unit tip without shifting the center.
// The template uses either a full column or two separate 56-unit loop legs.
export function compactArrowPoints(points: readonly PointTuple[]): PointTuple[] {
  const first = points[0], last = points.at(-1)!;
  const inset = (end: PointTuple, next: PointTuple): PointTuple =>
    [end[0] + Math.sign(next[0] - end[0]) * 32, end[1]];
  return [first, inset(first, points[1]), ...points.slice(1, -1), inset(last, points.at(-2)!), last];
}

interface Span {
  top: number;
  bottom: number;
  messageIndex: number;
}

// A return closes the last unanswered call in the opposite direction.
// The template admits at most 18 messages. Keep the search local to a phase.
export function activitySpans(
  messages: readonly NormalizedSequenceMessageSpec[],
  plans: readonly { points: PointTuple[]; phase?: unknown }[],
) {
  const spans = new Map<string, Span[]>();
  const pending: number[] = [];
  function add(participant: string, first: number, last: number) {
    const intervals = spans.get(participant) ?? [];
    intervals.push({
      top: plans[first].points[0][1],
      bottom: plans[last].points.at(-1)![1],
      messageIndex: first,
    });
    spans.set(participant, intervals);
  }

  for (const [i, { from, to, kind }] of messages.entries()) {
    if (plans[i].phase) pending.length = 0;
    if (from === to) {
      add(from, i, i);
    } else if (kind === "call") {
      pending.push(i);
    } else {
      for (let j = pending.length - 1; j >= 0; j--) {
        const call = pending[j];
        if (messages[call].from === to && messages[call].to === from) {
          pending.splice(j, 1);
          add(from, call, i);
          add(to, call, i);
          break;
        }
      }
    }
  }

  // Draw a nested exchange once per lifeline, in the outer call's color.
  for (const [id, intervals] of spans) {
    const merged: Span[] = [];
    for (const interval of intervals.sort((a, b) => a.top - b.top)) {
      const previous = merged.at(-1);
      if (previous && previous.bottom >= interval.top) {
        previous.bottom = Math.max(previous.bottom, interval.bottom);
      } else {
        merged.push(interval);
      }
    }
    spans.set(id, merged);
  }
  return spans;
}
