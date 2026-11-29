import {presentation} from '@locus-forge/locus-draw/scene';
import {
  anchoredLabelBox,
  diagramRoute,
  distanceBoxToPolyline,
  pageGeometry,
  pointAt,
  relationLabelGeometry,
  selectRelationPair,
} from '@locus-forge/locus-draw/geometry';

declare const model: any;
declare const sizes: Map<string, any>;
declare const layout: any;
declare const route: any;
declare const edge: any;
declare const points: number[][];
declare const boxes: Map<string, any>;
declare const elements: object[];
declare const runtime: any;
declare const template: object;
declare const fake: {purpose: string; list(): void; text(): void; charge(): void};

presentation.resolveGridLayout(model, sizes);
presentation.layoutModel(model, runtime, {legacy: false, template});
diagramRoute(model, edge, route, boxes, []);
relationLabelGeometry(model, edge, points, boxes, [], new Map(), []);
selectRelationPair(model, edge, route, points, boxes, [], new Map(), []);
pageGeometry.createPageLayer(model, layout);
pageGeometry.inspectPageScene(model, elements, () => {}, {baselineElements: elements});
presentation.toLayoutRequest(model, sizes);
presentation.autoLayout(model, sizes, runtime);
anchoredLabelBox(points, 20, 10, {at: .5, side: 'above', gap: 8});
presentation.compileLayoutHints(model);
presentation.validateLayoutHints({hints: [], nodeIds: [], family: 'semantic', report() {}});
pointAt(points, .5);
distanceBoxToPolyline({x: 0, y: 0, width: 1, height: 1}, points);

// @ts-expect-error Public grid resolution has no caller budget option.
presentation.resolveGridLayout(model, sizes, {budget: fake});
// @ts-expect-error Public layout options retain legacy/template only.
presentation.layoutModel(model, runtime, {legacy: false, template, budget: fake});
// @ts-expect-error Public diagram routing has no caller budget parameter.
diagramRoute(model, edge, route, boxes, [], fake);
// @ts-expect-error Public label placement has no caller budget parameter.
relationLabelGeometry(model, edge, points, boxes, [], new Map(), [], fake);
// @ts-expect-error Public detour retry has no caller budget parameter.
selectRelationPair(model, edge, route, points, boxes, [], new Map(), [], fake);
// @ts-expect-error Public page composition has no caller budget option.
pageGeometry.createPageLayer(model, layout, {budget: fake});
// @ts-expect-error Public page inspection retains baselineElements only.
pageGeometry.inspectPageScene(model, elements, () => {}, {baselineElements: elements, budget: fake});
// @ts-expect-error Public layout request has no caller budget parameter.
presentation.toLayoutRequest(model, sizes, fake);
// @ts-expect-error Public auto-layout has no caller budget parameter.
presentation.autoLayout(model, sizes, runtime, fake);
// @ts-expect-error Public anchoring has no caller budget option.
anchoredLabelBox(points, 20, 10, {at: .5, side: 'above', gap: 8}, {budget: fake});
// @ts-expect-error Public hint compilation has no caller budget parameter.
presentation.compileLayoutHints(model, fake);
// @ts-expect-error Public hint validation has no caller budget option.
presentation.validateLayoutHints({hints: [], nodeIds: [], family: 'semantic', report() {}, budget: fake});
// @ts-expect-error Public interpolation has no caller budget option.
pointAt(points, .5, {budget: fake});
// @ts-expect-error Public path distance has no caller budget option.
distanceBoxToPolyline({x: 0, y: 0, width: 1, height: 1}, points, {budget: fake});
