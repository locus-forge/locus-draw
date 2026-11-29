import {distanceBoxToPolyline, pointAt} from '@locus-forge/locus-draw/geometry';
declare const fake: {purpose: string; list(): void; text(): void; charge(): void};
pointAt([[0, 0], [1, 0]], .5);
distanceBoxToPolyline({x: 0, y: 0, width: 1, height: 1}, [[0, 0], [1, 0]]);
// @ts-expect-error Public geometry interpolation has no caller budget argument.
pointAt([[0, 0], [1, 0]], .5, {budget: fake});
// @ts-expect-error Public path distance has no caller budget argument.
distanceBoxToPolyline({x: 0, y: 0, width: 1, height: 1}, [[0, 0], [1, 0]], {budget: fake});
