import {
  measureRoute,
  type MeasuredRoute,
  type RouteArrow,
  type RoutePoint,
  RouteGeometryError,
} from "@locus-forge/locus-draw/geometry";

const arrow: RouteArrow = {
  x: 0,
  y: 0,
  points: [[0, 0], [50, 80], [100, 0]],
  roundness: { type: 2 },
  roughness: 0,
  angle: 0,
};
const route: MeasuredRoute = measureRoute(arrow);
const point: RoutePoint = route.pointAt(0.5);
const inverse: number = route.project(point).fraction;
const openIntersection: boolean = route.intersectsBox({
  left: 0,
  top: 0,
  right: 10,
  bottom: 10,
});
const closedIntersection: boolean = route.touchesBox(
  { x: 0, y: 0, width: 10, height: 10 },
  2,
);
void [inverse, openIntersection, closedIntersection, RouteGeometryError];

declare const fakeBudget: {
  purpose: string;
  list(): void;
  text(): void;
  charge(): void;
};
// @ts-expect-error Public measured routes do not accept caller budget authority.
measureRoute(arrow, { budget: fakeBudget });

// @ts-expect-error Editable points must remain coordinate pairs.
measureRoute({ x: 0, y: 0, points: [[0]] });
