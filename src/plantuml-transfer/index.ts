/**
 * PlantUML transfer: run the installed PlantUML and turn each SVG page into an
 * editable Excalidraw scene. `convertPlantumlSvg` is pure and runs in Node or
 * the browser; `./browser.js` finishes a page with Excalidraw's official
 * conversion; the runner owns PlantUML discovery, include policy and output checks.
 */
export { convertPlantumlSvg } from './scene.js';
export type { TransferAddress, TransferElement, TransferFile, TransferPage, TransferStats } from './scene.js';
export { parseSvgDocument } from './svg-document.js';
export type { SvgNode } from './svg-document.js';
export { expandIncludes } from './includes.js';
export { DRAW_PREFIX, detailsBlockBoundary, detailsCallFailure, partlySelectedDetails, readDrawRecords, recordsByPage, scanDrawRecords } from './records.js';
export type { DetailsRecord, DrawRecordScan, PageRecords, PlaceRecord } from './records.js';
export { placeOnGrid } from './placement.js';
export type { GridElement, GridReport } from './placement.js';
export { DETAILS_FORMAT, confirmDetails, detailsOf } from './details.js';
export type { DetailsBinding, DetailsEntry, DetailsReport } from './details.js';
export type { ExpandedSource, IncludeRoots, LineOrigin } from './includes.js';
export {
  DRAW_RESOURCE_DIR, PLANTUML_ENV, findPlantuml, plantumlEnvironment, readPlantumlOutput, renderPlantumlPages,
} from './runner.js';
export type { PlantumlExecutable, RenderResult, RenderedPage } from './runner.js';
