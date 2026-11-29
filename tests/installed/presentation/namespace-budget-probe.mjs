import {presentation} from '@locus-forge/locus-draw/scene';
import * as geometry from '@locus-forge/locus-draw/geometry';
import {verifyNamespaceBudgetMatrix} from './namespace-budget-matrix.mjs';
const result = verifyNamespaceBudgetMatrix({presentation, geometry});
console.log(JSON.stringify({node: process.version, rows: 14,
  ordinaryAccepted: result.ordinaryRows.length,
  forgedRejected: result.forgedRows.length,
  forgedCalls: result.forgedRows.reduce((sum, row) => sum + row.forgedCalls, 0),
  guardedReads: result.forgedRows.reduce((sum, row) => sum + row.guardedReads, 0),
  inventory: result.forgedRows.map(row => row.name)}));
