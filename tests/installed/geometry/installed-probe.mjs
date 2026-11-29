import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import rough from "roughjs";
import { measureRoute } from "@locus-forge/locus-draw/geometry";

const route = measureRoute({
  x: 0,
  y: 0,
  points: [[0, 0], [50, 80], [100, 0]],
  roundness: { type: 2 },
  roughness: 0,
  angle: 0,
});
assert.equal(route.kind, "native-curve");
assert.ok(route.length > 150 && route.length < 220);
assert.equal(route.intersectsBox({ left: 9.25, top: 19.25, right: 10.75, bottom: 20.75 }), true);
assert.deepEqual(route.points, [[0, 0], [50, 80], [100, 0]]);

const line = measureRoute({
  x: 16_000_000,
  y: 16_000_000,
  points: [[0, 0], [100, 0], [200, 0]],
  roundness: { type: 2 },
  roughness: 0,
  angle: 0,
});
assert.ok(Math.abs(line.pointAt(0.25)[0] - 16_000_050) < 0.001);
assert.ok(Math.abs(line.project([16_000_050, 16_000_000]).fraction - 0.25) < 0.001);

const unstable = measureRoute({
  x: 0,
  y: 0,
  points: [[0, 0], [100, 100], [200, 90], [300, -30 + 1e-13]],
  roundness: { type: 2 },
  roughness: 0,
  angle: 0,
});
assert.ok(unstable.bounds.bottom >= 109.20454545454544);
assert.equal(unstable.intersectsBox({ left: 140, top: 109.202, right: 142, bottom: 110 }), true);

const diagonal = measureRoute({
  x: 0,
  y: 0,
  points: [[0, 0], [100, 100]],
  roundness: { type: 2 },
  roughness: 0,
  angle: 0,
});
assert.equal(diagonal.intersectsBox({ left: 29, top: 30, right: 30, bottom: 31 }), false);
assert.equal(diagonal.touchesBox({ left: 29, top: 30, right: 30, bottom: 31 }), true);

const gapShift = 1_000_000;
const closedGapRoute = measureRoute({
  x: 0,
  y: 0,
  points: [[0, 0], [50, 100], [55, 0], [100, 0]].map(([x, y]) => [
    gapShift + x,
    gapShift + y,
  ]),
  roundness: { type: 2 },
  roughness: 0,
  angle: 0,
});
const closedGapBox = {
  left: gapShift + 60,
  top: gapShift - 10,
  right: gapShift + 80,
  bottom: gapShift - 200 / 27,
};
assert.equal(closedGapRoute.intersectsBox(closedGapBox), false);
assert.throws(
  () => closedGapRoute.touchesBox(closedGapBox),
  (error) => error.code === "LAYOUT_RESOURCE_LIMIT",
);

let guardedReads = 0;
const guardedPoints = Array.from({ length: 4098 }, () => [0, 0]);
Object.defineProperty(guardedPoints, 0, {
  get() {
    guardedReads += 1;
    return [0, 0];
  },
});
assert.throws(
  () => measureRoute({
    x: 0,
    y: 0,
    points: guardedPoints,
    roundness: { type: 2 },
    roughness: 0,
    angle: 0,
  }),
  (error) => error.code === "LAYOUT_RESOURCE_LIMIT",
);
assert.equal(guardedReads, 0);

let fakeBudgetReads = 0;
const guardedArrow = Object.defineProperty({ x: 0, y: 0 }, "points", {
  get() {
    fakeBudgetReads += 1;
    throw new Error("MEASURE_ROUTE_POINT_READ");
  },
});
assert.throws(
  () => measureRoute(guardedArrow, {
    budget: { purpose: "inspection", list() {}, text() {}, charge() {} },
  }),
  (error) => error.message === "A library-owned work budget capability is required.",
);
assert.equal(fakeBudgetReads, 0);

const operations = rough.generator().curve(route.points, {
  curveTightness: 0,
  disableMultiStroke: true,
  roughness: 0,
  seed: 0,
}).sets[0].ops;
assert.equal(operations.filter((operation) => operation.op === "bcurveTo").length, 2);
const roughPackage = JSON.parse(
  await readFile(new URL(import.meta.resolve("roughjs/package.json")), "utf8"),
);
assert.equal(roughPackage.version, "4.6.4");
console.log(JSON.stringify({
  node: process.version,
  kind: route.kind,
  arcLengthQuarter: line.pointAt(0.25),
  enclosingBottom: unstable.bounds.bottom,
  closedCorner: true,
  positiveClosedGap: "LAYOUT_RESOURCE_LIMIT",
  earlyAdmissionReads: guardedReads,
  fakeBudgetReads,
  publicGeometryImport: true,
  roughjs: roughPackage.version,
}));
