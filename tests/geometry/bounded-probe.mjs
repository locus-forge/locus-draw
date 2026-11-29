import assert from "node:assert/strict";
import {
  createWorkBudget,
  DRAW_RESOURCE_LIMITS,
} from "../../src/limits.js";
import { measureRoute } from "../../src/presentation/routeGeometry.js";

const native = (points) => ({
  x: 0,
  y: 0,
  points,
  roundness: { type: 2 },
  roughness: 0,
  angle: 0,
});

function guardedCase(name, pointCount, budget) {
  let reads = 0;
  const points = Array.from({ length: pointCount }, () => [0, 0]);
  Object.defineProperty(points, 0, {
    get() {
      reads += 1;
      return [0, 0];
    },
  });
  let code;
  try {
    measureRoute(native(points), budget ? { budget } : undefined);
  } catch (error) {
    code = error.code;
  }
  assert.equal(code, "LAYOUT_RESOURCE_LIMIT");
  assert.equal(reads, 0);
  return { name, points: pointCount, reads, code };
}

const exhausted = createWorkBudget("inspection");
exhausted.charge("values", DRAW_RESOURCE_LIMITS.values, "/probe");
const cases = [
  guardedCase("global-list-limit", DRAW_RESOURCE_LIMITS.listLength + 1),
  guardedCase("native-curve-limit", DRAW_RESOURCE_LIMITS.metricPoints + 2),
  guardedCase("exhausted-values-budget", 100, exhausted),
];
console.log(JSON.stringify({ heapLimitMB: 64, cases }));
