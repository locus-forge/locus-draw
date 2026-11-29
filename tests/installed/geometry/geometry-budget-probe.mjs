import assert from 'node:assert/strict';
import {distanceBoxToPolyline, pointAt} from '@locus-forge/locus-draw/geometry';

const rows = [];
for (const name of ['pointAt', 'distanceBoxToPolyline']) for (const forged of [false, true]) {
  let reads = 0;
  const points = new Array(16385);
  for (const index of [0, 1]) Object.defineProperty(points, index, {
    get() {reads++; throw new Error('PROBE_POINT_READ');},
  });
  const fake = {purpose: 'inspection', list() {}, text() {}, charge() {}};
  let error;
  try {
    if (name === 'pointAt') pointAt(points, .5, forged ? {budget: fake} : undefined);
    else distanceBoxToPolyline({x: 0, y: 0, width: 1, height: 1}, points,
      forged ? {budget: fake} : undefined);
  } catch (caught) {error = caught;}
  if (forged) assert.equal(error?.message, 'A library-owned work budget capability is required.');
  else assert.equal(error?.code, 'LAYOUT_RESOURCE_LIMIT');
  assert.equal(reads, 0);
  rows.push({name, forged, reads, code: error?.code, message: error?.message});
}
console.log(JSON.stringify({node: process.version, rows,
  scope: 'Sparse 16385 route with throwing first-read guards; no point read or allocation'}));
