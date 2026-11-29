import assert from 'node:assert/strict';
import {compileConstraints, excalidrawLabelPath, layoutGraph, placeRouteLabels}
  from '@locus-forge/locus-draw/graph-layout';

const fake = {purpose: 'build', calls: 0, list() {this.calls++;}, text() {this.calls++;}, charge() {this.calls++;}};
let runtimeCalls = 0;
const failures = [];
const observe = (name, run) => {
  try {run(); assert.fail(`${name} accepted an unaffordable operation`);}
  catch (error) {
    assert.equal(error.code, 'LAYOUT_RESOURCE_LIMIT', `${name}: ${error.stack}`);
    failures.push({name, code: error.code, path: error.diagnostics[0].path});
  }
};
const request = {
  nodes: new Array(16385), edges: [], profile: {baseNodeGap: null, wideLabelCorridors: true,
    alignAdjacentRows: true, preferContentLabels: true, routeNudge: 64},
  labelTypography: {fontSize: 18, lineHeight: 1.25, paddingX: 12, paddingY: 6},
  fit: {viewport: {width: 1000, height: 1000}, minZoom: .1, maxZoom: 30,
    paddingFraction: .94, maxSideDrop: .2},
};
observe('layoutGraph', () => layoutGraph(request, {budget: fake,
  runtime: {graphviz: {layout() {runtimeCalls++;}}, Avoid: {}}}));
observe('compileConstraints', () => compileConstraints(new Array(16385), [], fake));
observe('placeRouteLabels', () => placeRouteLabels(new Map(), new Map([['edge', {
  edge: {id: 'edge'}, points: [[0, 0], [262144, 0]],
}]]), new Map([['edge', {width: 10, height: 10}]]), {budget: fake}));
observe('excalidrawLabelPath', () => excalidrawLabelPath(
  Array.from({length: 16385}, () => [0, 0]), [0, 0], 17, fake));
assert.equal(fake.calls, 0);
assert.equal(runtimeCalls, 0);
for (const specifier of [
  '@locus-forge/locus-draw/resources',
  '@locus-forge/locus-draw/graph-layout/pipeline',
  '@locus-forge/locus-draw/graph-layout/constraints',
  '@locus-forge/locus-draw/graph-layout/labels',
]) {
  await assert.rejects(import(specifier), error => error.code === 'ERR_PACKAGE_PATH_NOT_EXPORTED');
}
console.log(JSON.stringify({node: process.version, failures, forgedCalls: fake.calls,
  runtimeCalls, mandatoryPublicBudget: true, internalSubpathsNotExported: true}));
