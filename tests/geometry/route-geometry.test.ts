import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import rough from "roughjs";
import { describe, expect, it } from "vitest";
import {
  measureRoute,
  RouteGeometryError,
  routeEntersBox,
} from "../../src/presentation/routeGeometry.js";
import {
  createWorkBudget,
  DRAW_RESOURCE_LIMITS,
  LayoutResourceError,
} from "../../src/limits.js";

const nativeArrow = (points: number[][], extra: Record<string, unknown> = {}) => ({
  x: 0,
  y: 0,
  points,
  roundness: { type: 2 },
  roughness: 0,
  angle: 0,
  ...extra,
});

const curvePoints = [
  [0, 0],
  [50, 80],
  [100, 0],
];

const recordedSdkPoints = [
  [0, 0],
  [160, -100],
  [320, 0],
];

const recordedSdkCubics = [
  [
    [0, 0],
    [26.666666666666668, -16.666666666666668],
    [106.66666666666666, -100],
    [160, -100],
  ],
  [
    [160, -100],
    [213.33333333333334, -100],
    [293.3333333333333, -16.666666666666668],
    [320, 0],
  ],
];

function derivative(cubic: number[][], at: number) {
  const rest = 1 - at;
  return [0, 1].map(
    (axis) =>
      3 * rest * rest * (cubic[1][axis] - cubic[0][axis]) +
      6 * rest * at * (cubic[2][axis] - cubic[1][axis]) +
      3 * at * at * (cubic[3][axis] - cubic[2][axis]),
  );
}

// Independent numerical oracle over the recorded public RoughJS operations.
function simpsonLength(cubic: number[][], steps = 20_000) {
  let sum = 0;
  const speed = (at: number) => Math.hypot(...derivative(cubic, at));
  for (let index = 0; index <= steps; index += 1) {
    const weight = index === 0 || index === steps ? 1 : index % 2 ? 4 : 2;
    sum += weight * speed(index / steps);
  }
  return sum / (3 * steps);
}

describe("bounded native curve geometry", () => {
  it("matches the recorded RoughJS 4.6.4 centerline without counting a second render pass", () => {
    const operations = rough
      .generator()
      .curve(recordedSdkPoints, {
        curveTightness: 0,
        preserveVertices: true,
        roughness: 0,
        seed: 42,
      })
      .sets[0].ops;
    expect(operations).toEqual([
      { op: "move", data: [0, 0] },
      { op: "bcurveTo", data: recordedSdkCubics[0].slice(1).flat() },
      { op: "bcurveTo", data: recordedSdkCubics[1].slice(1).flat() },
      { op: "move", data: [0, 0] },
      { op: "bcurveTo", data: recordedSdkCubics[0].slice(1).flat() },
      { op: "bcurveTo", data: recordedSdkCubics[1].slice(1).flat() },
    ]);

    const route = measureRoute(nativeArrow(recordedSdkPoints, { x: 80, y: 160 }));
    const oracle = recordedSdkCubics.reduce(
      (total, cubic) => total + simpsonLength(cubic),
      0,
    );
    expect(route.kind).toBe("native-curve");
    expect(Math.abs(route.length - oracle)).toBeLessThanOrEqual(
      route.lengthError + 1e-8,
    );
    expect(route.lengthError).toBeLessThanOrEqual(0.05);
    expect(route.start).toEqual([80, 160]);
    expect(route.end).toEqual([400, 160]);
    expect(route.length).toBeGreaterThan(350);
    expect(route.length).toBeLessThan(420);
    expect(route.length).toBeLessThan(765.7117919921875 / 1.9);
  });

  it("keeps canonical editable points while reporting analytical overshoot bounds", () => {
    const points = [
      [0, 0],
      [50, 100],
      [55, 0],
      [100, 0],
    ];
    const original = structuredClone(points);
    const route = measureRoute(nativeArrow(points));
    expect(route.points).toEqual(points);
    expect(points).toEqual(original);
    expect(route.bounds.top).toBeLessThan(-7.4);
    expect(route.bounds.bottom).toBeGreaterThanOrEqual(100);
    expect(route.start).toEqual([0, 0]);
    expect(route.end).toEqual([100, 0]);
    expect(Object.keys(route)).not.toContain("adaptivePoints");
  });

  it("distinguishes the cubic from its editable control polyline in both directions", () => {
    const route = measureRoute(nativeArrow(curvePoints));
    const curveOnly = { left: 9.25, top: 19.25, right: 10.75, bottom: 20.75 };
    const polylineOnly = { left: 9.25, top: 15.25, right: 10.75, bottom: 16.75 };
    expect(route.intersectsBox(curveOnly)).toBe(true);
    expect(routeEntersBox(curvePoints, curveOnly)).toBe(false);
    expect(route.intersectsBox(polylineOnly)).toBe(false);
    expect(routeEntersBox(curvePoints, polylineOnly)).toBe(true);
  });

  it("keeps open-interior and closed-clearance contact distinct at a tangent", () => {
    const route = measureRoute(nativeArrow(curvePoints));
    const tangent = { left: 49, top: 80, right: 51, bottom: 90 };
    const clear = { left: 49, top: 80.001, right: 51, bottom: 90 };
    const crossing = { left: 49, top: 79.999, right: 51, bottom: 90 };
    expect(route.intersectsBox(tangent)).toBe(false);
    expect(route.touchesBox(tangent)).toBe(true);
    expect(route.touchesBox(clear)).toBe(false);
    expect(route.intersectsBox(crossing)).toBe(true);
    expect(route.distanceToBox({ x: 49, y: 90, width: 2, height: 2 })).toBeCloseTo(
      10,
      1,
    );
  });

  it("uses one arc-length model for forward lookup and inverse projection", () => {
    const route = measureRoute(nativeArrow(curvePoints));
    for (const fraction of [0.1, 0.37, 0.65, 0.9]) {
      const point = route.pointAt(fraction);
      const inverse = route.project(point);
      expect(inverse.distance).toBeLessThanOrEqual(inverse.error);
      expect(inverse.fraction).toBeCloseTo(fraction, 3);
    }
    const projection = route.project([50, 90]);
    expect(projection.distance).toBeCloseTo(10, 1);
    expect(projection.fraction).toBeCloseTo(0.5, 2);
  });

  it("inverts bounded arc length instead of treating cubic t as a length fraction", () => {
    for (const shift of [0, 1_000_000, 16_000_000]) {
      const line = measureRoute(
        nativeArrow([[0, 0], [100, 0], [200, 0]], { x: shift, y: shift }),
      );
      expect(line.pointAt(0.25)).toEqual([
        expect.closeTo(shift + 50, 6),
        shift,
      ]);
      expect(line.project([shift + 50, shift]).fraction).toBeCloseTo(0.25, 3);
    }

    const curve = measureRoute(nativeArrow(curvePoints));
    expect(curve.pointAt(0.25)).toEqual([
      expect.closeTo(21.006981366741705, 3),
      expect.closeTo(43.29214641924294, 3),
    ]);
    expect(curve.project([21.875, 45]).fraction).toBeCloseTo(
      0.25995087738164446,
      5,
    );
  });

  it("keeps a stable enclosing bound for a nearly degenerate derivative", () => {
    const route = measureRoute(
      nativeArrow([[0, 0], [100, 100], [200, 90], [300, -30 + 1e-13]]),
    );
    const witness = [140.9090909090909, 109.20454545454544];
    expect(route.bounds.left).toBeLessThanOrEqual(witness[0]);
    expect(route.bounds.right).toBeGreaterThanOrEqual(witness[0]);
    expect(route.bounds.top).toBeLessThanOrEqual(witness[1]);
    expect(route.bounds.bottom).toBeGreaterThanOrEqual(witness[1]);
    expect(
      route.intersectsBox({ left: 140, top: 109.202, right: 142, bottom: 110 }),
    ).toBe(true);
  });

  it("certifies exact closed corners and separates translated gaps from penetration", () => {
    for (const end of [100, 111])
      for (const contact of [1, 10, 25, 30, 40, 50, 60, 75, 90, 99]) {
        const route = measureRoute(nativeArrow([[0, 0], [end, end]]));
        const box = {
          left: contact - 1,
          top: contact,
          right: contact,
          bottom: contact + 1,
        };
        expect(route.intersectsBox(box)).toBe(false);
        expect(route.touchesBox(box)).toBe(true);
      }

    const shift = 16_000_000,
      route = measureRoute(
        nativeArrow(
          [[0, 0], [50, 100], [55, 0], [100, 0]].map(([x, y]) => [
            shift + x,
            shift + y,
          ]),
        ),
      ),
      tangent = shift - 200 / 27;
    const box = (bottom: number) => ({
      left: shift + 60,
      top: shift - 10,
      right: shift + 80,
      bottom,
    });
    expect(route.intersectsBox(box(tangent))).toBe(false);
    expect(() => route.touchesBox(box(tangent))).toThrow(LayoutResourceError);
    expect(route.touchesBox(box(tangent - 0.001))).toBe(false);
    expect(route.intersectsBox(box(tangent + 0.001))).toBe(true);

    const gapShift = 1_000_000,
      gapRoute = measureRoute(
        nativeArrow(
          [[0, 0], [50, 100], [55, 0], [100, 0]].map(([x, y]) => [
            gapShift + x,
            gapShift + y,
          ]),
        ),
      ),
      positiveGap = {
        left: gapShift + 60,
        top: gapShift - 10,
        right: gapShift + 80,
        bottom: gapShift - 200 / 27,
      };
    expect(gapRoute.intersectsBox(positiveGap)).toBe(false);
    expect(() => gapRoute.touchesBox(positiveGap)).toThrow(LayoutResourceError);
  });

  it("handles path crossings and closed clearance without reducing either path to control points", () => {
    const curve = measureRoute(nativeArrow(curvePoints));
    const crossing = measureRoute({ x: 0, y: 0, points: [[0, 40], [100, 40]] });
    const separate = measureRoute({ x: 0, y: 0, points: [[0, 90], [100, 90]] });
    const near = measureRoute({ x: 0, y: 0, points: [[50, 81], [50, 90]] });
    expect(curve.intersectsPath(crossing)).toBe(true);
    expect(curve.intersectsPath(separate)).toBe(false);
    expect(curve.intersectsPath(near)).toBe(false);
    expect(curve.intersectsPath(near, { clearance: 2 })).toBe(true);
  });

  it("is reversible and keeps degenerate and repeated native points finite", () => {
    const forward = measureRoute(nativeArrow(curvePoints));
    const reverse = measureRoute(nativeArrow([...curvePoints].reverse()));
    expect(reverse.length).toBeCloseTo(forward.length, 10);
    expect(reverse.pointAt(0.25)[0]).toBeCloseTo(forward.pointAt(0.75)[0], 6);
    expect(reverse.pointAt(0.25)[1]).toBeCloseTo(forward.pointAt(0.75)[1], 6);

    const zero = measureRoute(nativeArrow([[4, 5], [4, 5]]));
    expect(zero.length).toBe(0);
    expect(zero.pointAt(0.5)).toEqual([4, 5]);
    const repeated = measureRoute(
      nativeArrow([[0, 0], [0, 0], [10, 0], [10, 0], [20, 0]]),
    );
    expect(repeated.length).toBeGreaterThan(20);
    expect(Object.values(repeated.bounds).every(Number.isFinite)).toBe(true);
  });

  it("does not let solid, dashed, or dotted presentation duplicate the centerline", () => {
    const routes = ["solid", "dashed", "dotted"].map((strokeStyle) =>
      measureRoute(nativeArrow(curvePoints, { strokeStyle })),
    );
    expect(routes.map((route) => route.length)).toEqual([
      routes[0].length,
      routes[0].length,
      routes[0].length,
    ]);
    expect(routes.map((route) => route.bounds)).toEqual([
      routes[0].bounds,
      routes[0].bounds,
      routes[0].bounds,
    ]);
  });

  it("preserves exact historical polyline results", () => {
    const route = measureRoute({
      x: 10,
      y: 20,
      points: [[0, 0], [100, 0], [100, 100]],
    });
    expect(route).toMatchObject({
      kind: "polyline",
      complete: true,
      points: [[10, 20], [110, 20], [110, 120]],
      start: [10, 20],
      end: [110, 120],
      bounds: { left: 10, top: 20, right: 110, bottom: 120 },
      length: 200,
      lengthError: 0,
    });
    expect(route.pointAt(0.75)).toEqual([110, 70]);
    expect(route.project([110, 70])).toMatchObject({
      point: [110, 70],
      distance: 0,
      fraction: 0.75,
      error: 0,
    });
    expect(route.distanceToBox({ x: 130, y: 60, width: 20, height: 20 })).toBe(20);
    const overlap = measureRoute({ x: 0, y: 0, points: [[30, 20], [40, 20]] });
    expect(route.intersectsPath(overlap)).toBe(true);
  });

  it("refuses unsupported native modes and exposes budget exhaustion as incomplete work", () => {
    for (const change of [
      { roundness: { type: 3 } },
      { roughness: 1 },
      { angle: 0.1 },
      { elbowed: true },
    ])
      expect(() => measureRoute(nativeArrow(curvePoints, change))).toThrow(
        RouteGeometryError,
      );

    const budget = createWorkBudget("inspection");
    budget.charge(
      "candidates",
      DRAW_RESOURCE_LIMITS.candidates,
      "/curve-test",
    );
    expect(() =>
      measureRoute(nativeArrow(curvePoints), {
        budget,
        path: "/curve-test",
      }),
    ).toThrow(LayoutResourceError);
  });

  it("keeps one genuine budget capability through construction and measured access", () => {
    const fake = {
      purpose: "inspection",
      list() {},
      text() {},
      charge() {},
    };
    const genuine = createWorkBudget("inspection");
    for (const supplied of [fake, { ...genuine }, new Proxy(genuine, {})]) {
      let reads = 0;
      const arrow = Object.defineProperty({ x: 0, y: 0 }, "points", {
        get() {
          reads += 1;
          return [[0, 0], [1, 0]];
        },
      });
      expect(() => measureRoute(arrow as any, { budget: supplied } as any)).toThrow(
        TypeError,
      );
      expect(reads).toBe(0);
    }

    const shared = createWorkBudget("inspection");
    shared.charge(
      "comparisons",
      DRAW_RESOURCE_LIMITS.comparisons - 4,
      "/curve-test",
    );
    const route = measureRoute(
      { x: 0, y: 0, points: [[0, 0], [10, 0]] },
      { budget: shared, path: "/curve-test" } as any,
    );
    expect(route.pointAt(0.5)).toEqual([5, 0]);
    expect(() => route.pointAt(0.5)).toThrow(LayoutResourceError);
  });

  it("refuses list and budget limits before reading any forbidden point", () => {
    const output = execFileSync(
      process.execPath,
      [
        "--max-old-space-size=64",
        "--import",
        "tsx",
        fileURLToPath(new URL("./bounded-probe.mjs", import.meta.url)),
      ],
      { encoding: "utf8", timeout: 5_000 },
    );
    expect(JSON.parse(output)).toEqual({
      heapLimitMB: 64,
      cases: [
        {
          name: "global-list-limit",
          points: DRAW_RESOURCE_LIMITS.listLength + 1,
          reads: 0,
          code: "LAYOUT_RESOURCE_LIMIT",
        },
        {
          name: "native-curve-limit",
          points: DRAW_RESOURCE_LIMITS.metricPoints + 2,
          reads: 0,
          code: "LAYOUT_RESOURCE_LIMIT",
        },
        {
          name: "exhausted-values-budget",
          points: 100,
          reads: 0,
          code: "LAYOUT_RESOURCE_LIMIT",
        },
      ],
    });
  });
});
