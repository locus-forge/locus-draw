import type { NodeRecord, SliceMeta } from "./plan-types.js";
import type { TimelineTreeSpec } from "./types.js";

const ISO_DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_MONTH_RE = /^(\d{4})-(\d{2})$/;
const ISO_WEEK_RE = /^(\d{4})-W(\d{2})$/;
const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

type TimeKind = "day" | "month" | "week" | "custom";

function isoWeeksInYear(year: number): number {
  const dec28 = new Date(Date.UTC(year, 11, 28));
  const day = dec28.getUTCDay() || 7;
  dec28.setUTCDate(dec28.getUTCDate() + 4 - day);
  const yearStart = Date.UTC(dec28.getUTCFullYear(), 0, 1);
  return Math.ceil(((dec28.getTime() - yearStart) / 86_400_000 + 1) / 7);
}

function parseIsoDayUtc(value: string): number | null {
  const match = ISO_DAY_RE.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const ms = Date.UTC(year, month - 1, day);
  const date = new Date(ms);
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  return ms;
}

function classifyTimeValue(value: string): TimeKind {
  if (ISO_DAY_RE.test(value)) {
    if (parseIsoDayUtc(value) === null) {
      throw new Error(`Invalid ISO date "${value}".`);
    }
    return "day";
  }
  const monthMatch = ISO_MONTH_RE.exec(value);
  if (monthMatch) {
    const month = Number(monthMatch[2]);
    if (month < 1 || month > 12) {
      throw new Error(`Invalid ISO month "${value}".`);
    }
    return "month";
  }
  const weekMatch = ISO_WEEK_RE.exec(value);
  if (weekMatch) {
    const year = Number(weekMatch[1]);
    const week = Number(weekMatch[2]);
    if (week < 1 || week > isoWeeksInYear(year)) {
      throw new Error(`Invalid ISO week "${value}".`);
    }
    return "week";
  }
  return "custom";
}

function formatSliceLabel(key: string, multiYear: boolean): string {
  const dayMatch = ISO_DAY_RE.exec(key);
  if (dayMatch && parseIsoDayUtc(key) !== null) {
    const month = MONTHS_EN[Number(dayMatch[2]) - 1];
    const day = Number(dayMatch[3]);
    return multiYear ? `${month} ${day} '${dayMatch[1].slice(2)}` : `${month} ${day}`;
  }
  const monthMatch = ISO_MONTH_RE.exec(key);
  if (monthMatch) {
    const monthNum = Number(monthMatch[2]);
    if (monthNum >= 1 && monthNum <= 12) {
      return `${MONTHS_EN[monthNum - 1]} ${monthMatch[1]}`;
    }
  }
  const weekMatch = ISO_WEEK_RE.exec(key);
  if (weekMatch) {
    return multiYear ? `W${weekMatch[2]} '${weekMatch[1].slice(2)}` : `W${weekMatch[2]}`;
  }
  return key;
}

export function resolveSlices(
  spec: TimelineTreeSpec,
  axisMode: "slice" | "none",
  nodes: readonly NodeRecord[],
  nodeById: ReadonlyMap<string, NodeRecord>,
): SliceMeta[] {
  if (axisMode === "none") return [];

  const timeKeyByNode = new Map<string, string>();
  const timeKinds = new Set<TimeKind>();
  for (const record of nodes) {
    if (record.node.time === undefined) {
      throw new Error(`Timeline node "${record.node.id}" is missing time in slice axis mode.`);
    }
    const key = record.node.time.trim();
    timeKinds.add(classifyTimeValue(key));
    timeKeyByNode.set(record.node.id, key);
  }

  const explicitSlices = spec.axis?.slices;
  let orderedKeys: string[];
  if (explicitSlices !== undefined && explicitSlices.length > 0) {
    const seen = new Set<string>();
    const trimmedExplicit: string[] = [];
    for (const raw of explicitSlices) {
      if (typeof raw !== "string" || !raw.trim()) {
        throw new Error("Timeline axis.slices entries must be non-empty strings.");
      }
      const key = raw.trim();
      if (seen.has(key)) {
        throw new Error(`Duplicate entry "${key}" in timeline axis.slices.`);
      }
      classifyTimeValue(key);
      seen.add(key);
      trimmedExplicit.push(key);
    }
    const usedKeys = new Set(timeKeyByNode.values());
    for (const record of nodes) {
      const key = timeKeyByNode.get(record.node.id)!;
      if (!seen.has(key)) {
        throw new Error(`Timeline node "${record.node.id}" uses slice "${key}" not listed in axis.slices.`);
      }
    }
    orderedKeys = trimmedExplicit.filter(key => usedKeys.has(key));
  } else if (timeKinds.size === 1) {
    const [kind] = [...timeKinds];
    const uniqueKeys = [...new Set(timeKeyByNode.values())];
    if (kind === "day" || kind === "month" || kind === "week") {
      orderedKeys = uniqueKeys.sort((a, b) => a.localeCompare(b));
    } else {
      orderedKeys = inferCustomSliceOrder(uniqueKeys, nodes, nodeById, timeKeyByNode);
    }
  } else {
    throw new Error(
      "Inconsistent time formats across timeline nodes; use uniform ISO dates/weeks/months or provide explicit axis.slices.",
    );
  }

  const sliceIndexByKey = new Map(orderedKeys.map((key, idx) => [key, idx]));
  for (const record of nodes) {
    record.sliceIndex = sliceIndexByKey.get(timeKeyByNode.get(record.node.id)!)!;
  }

  for (const record of nodes) {
    for (const parentId of record.parents) {
      const parent = nodeById.get(parentId)!;
      if (parent.sliceIndex > record.sliceIndex) {
        throw new Error(
          `Chronological inversion: parent "${parent.node.id}" (${orderedKeys[parent.sliceIndex]}) is in a later slice than child "${record.node.id}" (${orderedKeys[record.sliceIndex]}).`,
        );
      }
    }
  }

  const years = new Set(orderedKeys.map(key => key.slice(0, 4)).filter(year => /^\d{4}$/.test(year)));
  const multiYear = years.size > 1;
  const showGaps = spec.axis?.showGaps !== false;

  return orderedKeys.map((key, idx) => {
    let gapDays: number | undefined;
    if (idx > 0 && showGaps) {
      const prevMs = parseIsoDayUtc(orderedKeys[idx - 1]);
      const currMs = parseIsoDayUtc(key);
      if (prevMs !== null && currMs !== null) {
        const diffDays = Math.round((currMs - prevMs) / 86_400_000);
        if (diffDays > 1) gapDays = diffDays - 1;
      }
    }
    return {
      key,
      label: formatSliceLabel(key, multiYear),
      gapDays,
      startCol: 0,
      colCount: 0,
    };
  });
}

function inferCustomSliceOrder(
  uniqueKeys: readonly string[],
  nodes: readonly NodeRecord[],
  nodeById: ReadonlyMap<string, NodeRecord>,
  timeKeyByNode: ReadonlyMap<string, string>,
): string[] {
  const firstSeen = new Map<string, number>();
  for (const record of nodes) {
    const key = timeKeyByNode.get(record.node.id)!;
    if (!firstSeen.has(key)) firstSeen.set(key, record.index);
  }

  const edges = new Map<string, Set<string>>(uniqueKeys.map(key => [key, new Set()]));
  const inDegree = new Map<string, number>(uniqueKeys.map(key => [key, 0]));
  for (const record of nodes) {
    const targetKey = timeKeyByNode.get(record.node.id)!;
    for (const parentId of record.parents) {
      const sourceKey = timeKeyByNode.get(nodeById.get(parentId)!.node.id)!;
      if (sourceKey === targetKey) continue;
      if (!edges.get(sourceKey)!.has(targetKey)) {
        edges.get(sourceKey)!.add(targetKey);
        inDegree.set(targetKey, inDegree.get(targetKey)! + 1);
      }
    }
  }

  const ready = uniqueKeys
    .filter(key => inDegree.get(key) === 0)
    .sort((a, b) => firstSeen.get(a)! - firstSeen.get(b)!);
  const ordered: string[] = [];
  while (ready.length > 0) {
    const current = ready.shift()!;
    ordered.push(current);
    for (const next of edges.get(current)!) {
      const remaining = inDegree.get(next)! - 1;
      inDegree.set(next, remaining);
      if (remaining === 0) {
        let insertAt = ready.length;
        while (insertAt > 0 && firstSeen.get(ready[insertAt - 1])! > firstSeen.get(next)!) insertAt--;
        ready.splice(insertAt, 0, next);
      }
    }
  }

  if (ordered.length !== uniqueKeys.length) {
    const cyclic = uniqueKeys.filter(key => (inDegree.get(key) ?? 0) > 0);
    throw new Error(`Inconsistent custom slices: cyclic dependencies across slices (${cyclic.join(", ")}).`);
  }
  return ordered;
}
