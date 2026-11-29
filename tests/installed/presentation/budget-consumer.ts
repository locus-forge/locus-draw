import {
  compileConstraints,
  excalidrawLabelPath,
  layoutGraph,
  placeRouteLabels,
  type GraphLayoutRequest,
  type LayoutOptions,
} from '@locus-forge/locus-draw/graph-layout';

declare const request: GraphLayoutRequest;
declare const fake: {purpose: string; list(): void; text(): void; charge(): void};
const ordinary: LayoutOptions = {};
layoutGraph(request, ordinary);
// @ts-expect-error Resource authority is not a public layout option.
const forgedOptions: LayoutOptions = {budget: fake};
// @ts-expect-error Public constraint compilation has no caller budget parameter.
compileConstraints([], [], fake);
// @ts-expect-error Public label placement has no caller budget option.
placeRouteLabels(new Map(), new Map(), new Map(), {budget: fake});
// @ts-expect-error Public route balancing has no caller budget parameter.
excalidrawLabelPath([[0, 0], [1, 0]], [0, 0], 17, fake);
void forgedOptions;
