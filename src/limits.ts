/** Engineering limits for the current dense representation and bounded JS algorithms.
 * These are Draw operation limits, not source/Map quotas or solver memory guarantees. */
export const DRAW_RESOURCE_LIMITS = Object.freeze({
  inputCoordinate: 2 ** 24,
  derivedCoordinate: 2 ** 25,
  derivedSize: 2 ** 26,
  gridTracks: 4096,
  listLength: 16384,
  values: 1_000_000,
  textUnits: 8_000_000,
  textFieldUnits: 65536,
  diagnostics: 100,
  areaDepth: 256,
  pathCandidates: 65536,
  candidates: 131072,
  comparisons: 8_000_000,
  metricPoints: 4096,
  rasterSide: 8192,
  rasterPixels: 16_777_216,
});
export class LayoutResourceError extends Error {
  readonly code = 'LAYOUT_RESOURCE_LIMIT';
  readonly diagnostics: {code: string; path: string; message: string}[];
  constructor(path: string, message: string) {
    super(message); this.name = 'LayoutResourceError';
    this.diagnostics = [{code: this.code, path, message}];
  }
}
export function resourceLimit(path: string, message: string): never {
  throw new LayoutResourceError(path, message);
}
type WorkKind = 'values' | 'textUnits' | 'candidates' | 'comparisons';
type WorkBalance = Record<WorkKind, number>;

export interface WorkBudget {
  readonly purpose: "build" | "inspection";
  charge(kind: WorkKind, count: number, path: string): void;
  list(length: number, path: string): void;
  text(value: string, path: string): void;
}
const workBudgetCapabilities = new WeakSet<object>();

/** Internal runtime authority. Structural lookalikes, copies and proxies are rejected. */
export function requireWorkBudget(value: unknown): WorkBudget {
  if (!value || typeof value !== 'object' || !workBudgetCapabilities.has(value))
    throw new TypeError('A library-owned work budget capability is required.');
  return value as WorkBudget;
}
/** Optional pair exploration stops separately from the operation's hard limits. */
export class PairComparisonLimit extends Error {
  constructor(readonly searchReduced = true) { super(); }
}
const budgetBalances = new WeakMap<WorkBudget, WorkBalance>();
const comparisonAllowances = new WeakMap<WorkBudget, WorkBalance>();
export function pairSearchBudget(parent: WorkBudget, phase = () => 'expansion', remainingRelations = 1): WorkBudget {
  const used = {comparisons:0,candidates:0,values:0,textUnits:0};
  const firstUsed = {...used};
  let fairShare: typeof used | undefined;
  if (!comparisonAllowances.has(parent)) comparisonAllowances.set(parent, {comparisons:750_000,candidates:8_000,values:50_000,textUnits:50_000});
  const child: WorkBudget = Object.freeze({
    purpose: parent.purpose,
    charge(kind: WorkKind, count: number, path: string) {
      const stage = phase(), first = stage === 'first';
      const tally = first ? firstUsed : used;
      const ceilings = first || stage === 'required' ? {comparisons:750_000,candidates:DRAW_RESOURCE_LIMITS.pathCandidates,values:50_000,textUnits:50_000}
        : {comparisons:150_000,candidates:1_200,values:10_000,textUnits:10_000};
      const left = comparisonAllowances.get(parent)!;
      // First-fit work remains mandatory. All later exploration shares the
      // balance with the current and still-unprocessed relations, plus the
      // final label/scene pass which also consumes the hard budget.
      if (!first && !fairShare) {
        const balance = budgetBalances.get(parent);
        fairShare = Object.fromEntries(Object.keys(used).map(kind => [kind,
          Math.floor((balance?.[kind as keyof typeof used] ?? Infinity) / (Math.max(1, remainingRelations) + 1)),
        ])) as typeof used;
      }
      const reserve = first ? {values:0,candidates:0,comparisons:0,textUnits:0}
        : {values:64,candidates:256,comparisons:1024,textUnits:1024};
      const reduced = !first && (tally[kind] + count > fairShare![kind]
        || count > (budgetBalances.get(parent)?.[kind] ?? Infinity) - reserve[kind])
        || stage === 'expansion' && count > left[kind];
      if (tally[kind] + count > ceilings[kind] || reduced)
        throw new PairComparisonLimit(stage !== 'expansion' || reduced);
      tally[kind] += count;
      if (stage === 'expansion') left[kind] -= count;
      parent.charge(kind, count, path);
    },
    list: parent.list,
    text(value: string, path: string) {
      if (parent.purpose === 'build' && value.length > DRAW_RESOURCE_LIMITS.textFieldUnits) throw new PairComparisonLimit();
      child.charge('textUnits', value.length, path);
    },
  });
  workBudgetCapabilities.add(child);
  return child;
}
/** A fresh operation owns this object. Explicitly pass it through retries and Fit. */
export function createWorkBudget(purpose: "build" | "inspection" = "build"): WorkBudget {
  const left: WorkBalance = {values: DRAW_RESOURCE_LIMITS.values, textUnits: DRAW_RESOURCE_LIMITS.textUnits,
    candidates: DRAW_RESOURCE_LIMITS.candidates, comparisons: DRAW_RESOURCE_LIMITS.comparisons};
  const budget: WorkBudget = {
    purpose,
    charge(kind, count, path) {
      if (!Number.isSafeInteger(count) || count < 0)
        resourceLimit(path, `Invalid ${kind} budget charge.`);
      if (count > left[kind]) {
        const limit = DRAW_RESOURCE_LIMITS[kind];
        resourceLimit(path, `The operation exhausted its ${kind} budget (${limit}). Used ${limit - left[kind]} units. The next step needs ${count}.`);
      }
      left[kind] -= count;
    },
    list(length, path) {
      if (!Number.isSafeInteger(length) || length < 0 || length > DRAW_RESOURCE_LIMITS.listLength)
        resourceLimit(path, `A build collection is limited to ${DRAW_RESOURCE_LIMITS.listLength} entries.`);
    },
    text(value, path) {
      if (purpose === "build" && value.length > DRAW_RESOURCE_LIMITS.textFieldUnits)
        resourceLimit(path, `A build text field is limited to ${DRAW_RESOURCE_LIMITS.textFieldUnits} UTF-16 code units.`);
      budget.charge('textUnits', value.length, path);
    },
  };
  const capability = Object.freeze(budget);
  workBudgetCapabilities.add(capability);
  budgetBalances.set(capability, left);
  return capability;
}
export function assertDerivedNumber(value: number, path: string, maximum = DRAW_RESOURCE_LIMITS.derivedCoordinate) {
  if (!Number.isFinite(value) || Math.abs(value) > maximum)
    resourceLimit(path, `Derived geometry exceeds the finite scene domain (±${maximum}).`);
}
export function assertDerivedSize(value: number, path: string) {
  if (!Number.isFinite(value) || value < 0 || value > DRAW_RESOURCE_LIMITS.derivedSize)
    resourceLimit(path, `Derived size must be in [0, ${DRAW_RESOURCE_LIMITS.derivedSize}].`);
}
export function assertDerivedBox(box: {x: number; y: number; width: number; height: number}, path: string) {
  assertDerivedNumber(box.x, path); assertDerivedNumber(box.y, path);
  assertDerivedSize(box.width, path); assertDerivedSize(box.height, path);
  assertDerivedNumber(box.x + box.width, path); assertDerivedNumber(box.y + box.height, path);
}
export function assertDerivedPoints(points: readonly (readonly number[])[], path: string, budget?: WorkBudget) {
  budget?.list(points.length, path); budget?.charge('values', points.length, path);
  let length = 0;
  for (let index = 0; index < points.length; index++) {
    const point = points[index];
    if (!Array.isArray(point) || point.length !== 2) resourceLimit(path, 'Derived route points must be coordinate pairs.');
    assertDerivedNumber(point[0], path); assertDerivedNumber(point[1], path);
    if (index) {
      length += Math.hypot(point[0] - points[index - 1][0], point[1] - points[index - 1][1]);
      if (!Number.isFinite(length)) resourceLimit(path, 'Derived route length must be finite.');
    }
  }
}
/** Called at phase boundaries, before conversion or a router consumes these values. */
export function assertSceneGeometry(elements: readonly any[], path: string, budget?: WorkBudget) {
  budget?.charge('values', elements.length, path);
  for (const element of elements) {
    assertDerivedNumber(element.x, path); assertDerivedNumber(element.y, path);
    if (element.width !== undefined) {
      assertDerivedSize(element.width, path); assertDerivedNumber(element.x + element.width, path);
    }
    if (element.height !== undefined) {
      assertDerivedSize(element.height, path); assertDerivedNumber(element.y + element.height, path);
    }
    if (element.points !== undefined) {
      budget?.list(element.points.length, path);
      for (const point of element.points) {
        assertDerivedNumber(point[0], path, DRAW_RESOURCE_LIMITS.derivedSize);
        assertDerivedNumber(point[1], path, DRAW_RESOURCE_LIMITS.derivedSize);
        assertDerivedNumber(element.x + point[0], path); assertDerivedNumber(element.y + point[1], path);
      }
    }
  }
}
export class RasterLimitError extends Error {
  readonly code = 'RASTER_LIMIT';
  readonly diagnostics: {code: string; path: string; message: string}[];
  constructor() {
    super(`PNG dimensions exceed ${DRAW_RESOURCE_LIMITS.rasterSide} pixels per side or ${DRAW_RESOURCE_LIMITS.rasterPixels} pixels in area.`);
    this.name = 'RasterLimitError';
    this.diagnostics = [{code: this.code, path: '/export/png', message: this.message}];
  }
}
/** Official getDimensions callback: padding is already included by the SDK. */
export function rasterDimensions(width: number, height: number, scale = 1) {
  if (![width, height, scale].every(value => Number.isFinite(value) && value > 0)) throw new RasterLimitError();
  const pixelsWide = Math.ceil(width * scale), pixelsHigh = Math.ceil(height * scale);
  if (!Number.isFinite(pixelsWide) || !Number.isFinite(pixelsHigh)
    || pixelsWide > DRAW_RESOURCE_LIMITS.rasterSide || pixelsHigh > DRAW_RESOURCE_LIMITS.rasterSide
    || pixelsWide > DRAW_RESOURCE_LIMITS.rasterPixels / pixelsHigh) throw new RasterLimitError();
  return {width: pixelsWide, height: pixelsHigh, scale};
}

/** Bounded inspection of known computational snapshot fields before hydration/cloning.
 * Extension metadata is not traversed. This never performs layout or sampling. */
export function inspectSnapshotResources(snapshot: any, budget: WorkBudget, path = '/scene', {checkGeometry = true} = {}) {
  const elements = snapshot?.elements, geometry = snapshot?.geometry;
  if (Array.isArray(elements)) {
    budget.list(elements.length, `${path}/elements`);
    budget.charge('values', elements.length, `${path}/elements`);
    for (const element of elements) {
      if (!element || typeof element !== 'object') continue;
      // Nonfinite/negative malformed geometry remains the inspector's existing
      // structural diagnostic. Finite but unrepresentable arithmetic is limited.
      for (const key of ['x', 'y']) if (checkGeometry && Number.isFinite(element[key])) assertDerivedNumber(element[key], `${path}/elements/${key}`);
      if (checkGeometry && [element.x, element.y, element.width, element.height].every(Number.isFinite) && element.width >= 0 && element.height >= 0)
        assertDerivedBox(element, `${path}/elements`);
      if (typeof element.id === 'string') budget.text(element.id, `${path}/elements/id`);
      for (const key of ['text', 'originalText']) if (!element.isDeleted && typeof element[key] === 'string') budget.text(element[key], `${path}/elements/${key}`);
      if (!element.isDeleted && typeof element.label?.text === 'string') budget.text(element.label.text, `${path}/elements/label/text`);
      for (const key of ['points', 'groupIds', 'boundElements']) if (Array.isArray(element[key])) {
        budget.list(element[key].length, `${path}/elements/${key}`);
        budget.charge('values', element[key].length * (key === 'points' ? 3 : 1), `${path}/elements/${key}`);
        if (checkGeometry && key === 'points') for (const point of element.points) {
          if (!Array.isArray(point) || point.length !== 2 || !point.every(Number.isFinite)) continue;
          assertDerivedNumber(point[0], `${path}/elements/points`, DRAW_RESOURCE_LIMITS.derivedSize);
          assertDerivedNumber(point[1], `${path}/elements/points`, DRAW_RESOURCE_LIMITS.derivedSize);
          if (Number.isFinite(element.x)) assertDerivedNumber(element.x + point[0], `${path}/elements/points`);
          if (Number.isFinite(element.y)) assertDerivedNumber(element.y + point[1], `${path}/elements/points`);
        }
      }
    }
  }
  if (Array.isArray(geometry?.parts)) {
    budget.list(geometry.parts.length, `${path}/geometry/parts`);
    budget.charge('values', geometry.parts.length, `${path}/geometry/parts`);
    for (const part of geometry.parts) if (part && typeof part === 'object') {
      for (const key of ['elementId', 'kind', 'subjectId', 'role', 'presentation', 'groupId', 'protectedAnchorId'])
        if (typeof part[key] === 'string') budget.text(part[key], `${path}/geometry/parts/${key}`);
    }
  }
  for (const key of ['labelAnchors', 'groupGeometry', 'autoRoutes']) {
    const catalog = geometry?.[key];
    if (!catalog || typeof catalog !== 'object') continue;
    let count = 0;
    for (const id in catalog) if (Object.hasOwn(catalog, id)) {
      budget.list(++count, `${path}/geometry/${key}`);
      budget.charge('values', 5, `${path}/geometry/${key}`);
      budget.text(id, `${path}/geometry/${key}`);
      if (key === 'autoRoutes' && Array.isArray(catalog[id])) {
        budget.list(catalog[id].length, `${path}/geometry/${key}`);
        budget.charge('values', catalog[id].length * 3, `${path}/geometry/${key}`);
      }
    }
  }
}

/** Reserve repeated, existing Draw composition scans; this does not solve layout.
 * Includes area/hint includes() membership and declared-legend subject lookups. */
export function reserveCompositionWork(model: any, budget: WorkBudget, path: string, passes = 1) {
  const nodes = model.nodes.length, edges = model.edges.length;
  const hints = model.layout.hints?.length ?? 0, areas = model.layout.areas?.length ?? 0;
  const notes = model.page?.notes?.length ?? 0, samples = model.page?.legend?.items?.length ?? 0;
  const members = (model.layout.areas ?? []).reduce((sum: number, area: any) => sum + area.nodeIds.length, 0);
  const pairs = nodes * nodes + nodes * hints * 8 + areas * areas * 8
    + (nodes + edges) * areas * 4 + notes * areas * 8 + hints * members * 8
    + samples * (nodes + edges + areas) * 4;
  budget.charge('comparisons', pairs * passes, path);
}
