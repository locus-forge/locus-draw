import type { Box, Position, Size } from '../graph-layout/types.js';
import type { WorkBudget } from '../limits.js';
import type { DrawingModel, DrawLayout } from '../scene/types.js';
import { DRAW_RESOURCE_LIMITS as LIMITS, createWorkBudget, requireWorkBudget, resourceLimit, assertDerivedBox, assertDerivedNumber, assertDerivedSize } from '../limits.js';
import { BUILD_FIT, C4_REFERENCE_PROFILE, isDiagramPresentationProfile } from './profiles.js';
import { relationLabelMetrics, wrapRelationLabel } from './relationLabels.js';
import { wrapText } from '../graph-layout/index.js';
import { wrapPresentationText } from './cards/text.js';

const MARGIN = 80;
const NOTE_FONT_SIZE = 14;
const NOTE_PADDING = 10;

const lines = (text: string) => String(text).replace(/\r\n?/gu, '\n').split('\n').length;

/** Resolve declarative cells after card measurement without persisting coordinates. */
/** Public calls own a fresh budget; the third argument is internal forwarding only. */
type GridNote = Box & { row: number; column: number; span: number; text: string };
export type GridLayout = Omit<NonNullable<DrawLayout['grid']>, 'noteCells'> & { noteCells: Map<string, GridNote> };

export function resolveGridLayout(model: Pick<DrawingModel, 'layout' | 'edges' | 'page' | 'presentationProfile' | 'handwritten'>, sizes: ReadonlyMap<string, Size>,
  _internalOptions?: { budget?: WorkBudget; widenBoundaries?: boolean }): GridLayout {
  const internal = _internalOptions ?? {};
  const budget = internal.budget === undefined
    ? createWorkBudget() : requireWorkBudget(internal.budget);
  const cells = model.layout?.grid?.cells ?? {};
  let [horizontalGap, verticalGap] = model.layout?.grid?.gap ?? (model.presentationProfile === C4_REFERENCE_PROFILE ? [72, 80] : [48, 64]);
  const entries: [string, [number, number]][] = [];
  const track = (value: number, path: string) => {
    if (!Number.isInteger(value) || value < 0 || value >= LIMITS.gridTracks)
      resourceLimit(path, `Dense grid indexes must be in [0, ${LIMITS.gridTracks - 1}].`);
  };
  for (const [index, gap] of [horizontalGap, verticalGap].entries())
    if (!Number.isFinite(gap) || gap <= 0 || gap > LIMITS.inputCoordinate)
      resourceLimit(`/layout/grid/gap/${index}`, 'Grid gap exceeds the spatial domain.');
  let rowCount = 1, columnCount = 1;
  for (const id in cells) if (Object.hasOwn(cells, id)) {
    budget.list(entries.length + 1, '/layout/grid/cells'); budget.charge('values', 1, '/layout/grid/cells');
    const cell = cells[id], path = `/layout/grid/cells/${String(id).replace(/~/g, '~0').replace(/\//g, '~1')}`;
    if (!Array.isArray(cell) || cell.length !== 2 || !sizes.has(id)) resourceLimit(path, 'Grid cells require known measured nodes and two track indexes.');
    track(cell[0], `${path}/0`); track(cell[1], `${path}/1`);
    assertDerivedSize(sizes.get(id)!.width, path); assertDerivedSize(sizes.get(id)!.height, path);
    rowCount = Math.max(rowCount, cell[0] + 1); columnCount = Math.max(columnCount, cell[1] + 1);
    entries.push([id, cell]);
  }
  const notes = model.page?.notes ?? [];
  budget.list(notes.length, '/page/notes');
  for (const [index, note] of notes.entries()) {
    if (!Array.isArray(note.cell)) continue;
    const path = `/page/notes/${index}/cell`, [row, column, declaredSpan] = note.cell, span = declaredSpan ?? 1;
    track(row, `${path}/0`); track(column, `${path}/1`);
    if (!Number.isInteger(span) || span < 1 || span > LIMITS.gridTracks || column >= columnCount || span > columnCount - column)
      resourceLimit(path, 'A note span must fit within the dense grid columns.');
    budget.text(note.text, `/page/notes/${index}/text`);
    rowCount = Math.max(rowCount, row + 1);
  }
  // Refuse amplification before allocating tracks, summing dimensions or measuring text.
  for (const [count, gap] of [[columnCount, horizontalGap], [rowCount, verticalGap]])
    if (count - 1 > (LIMITS.derivedCoordinate - MARGIN) / gap)
      resourceLimit('/layout/grid', 'Accumulated grid gaps exceed the derived scene domain.');
  budget.charge("values", (rowCount + columnCount) * 4, "/layout/grid");
  const columnWidths = Array.from({ length: columnCount }, () => 0);
  const rowHeights = Array.from({ length: rowCount }, () => 0);

  for (const [id, [row, column]] of entries) {
    const size = sizes.get(id);
    if (!size) continue;
    columnWidths[column] = Math.max(columnWidths[column], size.width);
    rowHeights[row] = Math.max(rowHeights[row], size.height);
  }
  if (!model.layout?.grid?.gap && isDiagramPresentationProfile(model.presentationProfile)) {
    const baseWidth = columnWidths.reduce((sum, width) => sum + width, MARGIN * 2) + horizontalGap * (columnCount - 1);
    const baseHeight = rowHeights.reduce((sum, height) => sum + height, MARGIN * 2) + verticalGap * (rowCount - 1);
    const cap = (base: number, count: number, gap: number, viewport: number) => count <= 1 ? gap : Math.max(gap, Math.min(240,
      gap + (Math.min(base / (1 - BUILD_FIT.maxSideDrop), viewport * BUILD_FIT.paddingFraction / BUILD_FIT.minZoom) - base) / (count - 1)));
    const maxHorizontal = cap(baseWidth, columnCount, horizontalGap, BUILD_FIT.viewport.width);
    const maxVertical = cap(baseHeight, rowCount, verticalGap, BUILD_FIT.viewport.height);
    for (const edge of model.edges) {
      const a = cells[edge.from], b = cells[edge.to];
      if (!a || !b || model.layout.routes?.[edge.id]?.waypoints?.length) continue;
      const metrics = relationLabelMetrics(model, edge, budget);
      if (!metrics) continue;
      if (a[0] === b[0] && Math.abs(a[1] - b[1]) === 1) {
        if (metrics.width <= horizontalGap - 8 || wrapRelationLabel(metrics, horizontalGap - 8, budget)) continue;
        let low = horizontalGap - 8, high = metrics.width;
        // Find the smallest corridor allowing at most three whole-word lines.
        for (let attempt = 0; attempt < 12 && high - low > 0.25; attempt++) {
          const middle = (low + high) / 2;
          if (wrapRelationLabel(metrics, middle, budget)) high = middle; else low = middle;
        }
        horizontalGap = Math.min(maxHorizontal, Math.max(horizontalGap, Math.ceil(high + 8)));
      } else if (a[1] === b[1] && Math.abs(a[0] - b[0]) === 1) {
        // Vertical corridors constrain height; wrapping would make them worse.
        verticalGap = Math.min(maxVertical, Math.max(verticalGap, Math.ceil(metrics.height + 8)));
      }
    }
  }
  const columnGaps = Array.from({ length: columnCount - 1 }, () => horizontalGap);
  if (internal.widenBoundaries !== false && model.layout?.grid?.gap && isDiagramPresentationProfile(model.presentationProfile)) {
    for (const edge of model.edges) {
      const a = cells[edge.from], b = cells[edge.to];
      if (!a || !b || a[0] !== b[0] || Math.abs(a[1] - b[1]) !== 1
        || model.layout.routes?.[edge.id]?.waypoints?.length) continue;
      const metrics = relationLabelMetrics(model, edge, budget);
      if (!metrics) continue;
      const corridor = horizontalGap + (columnWidths[a[1]] - sizes.get(edge.from)!.width) / 2
        + (columnWidths[b[1]] - sizes.get(edge.to)!.width) / 2;
      if (metrics.width <= corridor - 8 || wrapRelationLabel(metrics, corridor - 8, budget)) continue;
      const shortage = metrics.width + 8 - corridor;
      if (shortage <= 64) {
        const boundary = Math.min(a[1], b[1]);
        columnGaps[boundary] = Math.max(columnGaps[boundary], horizontalGap + shortage);
      }
    }
  }
  const rowOffsets = new Map(entries.map(([id]) => [id, 0]));
  const neighbours: [string, string][] = [];
  if (isDiagramPresentationProfile(model.presentationProfile)) for (const edge of model.edges) {
    const a = cells[edge.from], b = cells[edge.to];
    const ports = model.layout.presentation?.relations?.[edge.id]?.ports;
    if (!a || !b || a[0] !== b[0] || Math.abs(a[1] - b[1]) !== 1
      || model.layout.routes?.[edge.id]?.waypoints?.length || ports?.from || ports?.to) continue;
    budget.charge('values', 2, '/layout/grid');
    neighbours.push([edge.from, edge.to]);
  }
  // Solve all neighbour band constraints before placing cards, independent of relation order.
  for (let pass = 0; pass < entries.length; pass++) {
    let changed = false;
    for (const [a, b] of neighbours) for (const [id, neighbour] of [[a, b], [b, a]]) {
      budget.charge('comparisons', 1, '/layout/grid');
      const required = rowOffsets.get(neighbour)! + sizes.get(neighbour)!.height * 0.1 - sizes.get(id)!.height * 0.9;
      if (required > rowOffsets.get(id)!) {
        rowOffsets.set(id, required);
        changed = true;
      }
    }
    if (!changed) break;
  }
  const columnLefts: number[] = [], rowTops: number[] = [];
  let cursor = MARGIN;
  for (const [index, width] of columnWidths.entries()) {
    assertDerivedNumber(cursor + width, '/layout/grid'); columnLefts.push(cursor); cursor += width + (columnGaps[index] ?? 0);
  }

  const noteCells = new Map<string, Omit<GridNote, 'x' | 'y'>>();
  for (const [noteIndex, note] of notes.entries()) {
    if (!Array.isArray(note.cell)) continue;
    const [row, column, declaredSpan] = note.cell, span = declaredSpan ?? 1;
    budget.charge("comparisons", span, `/page/notes/${noteIndex}/cell`);
    const width = columnWidths.slice(column, column + span).reduce((sum, value) => sum + value, 0)
      + columnGaps.slice(column, column + span - 1).reduce((sum, value) => sum + value, 0);
    assertDerivedSize(width, '/page/notes/cell');
    const noteWidth = Math.max(1, width - NOTE_PADDING * 2);
    const wrapped = model.handwritten ? wrapPresentationText(model, note.text, noteWidth, NOTE_FONT_SIZE)
      : wrapText(note.text, noteWidth, NOTE_FONT_SIZE);
    const height = lines(wrapped) * NOTE_FONT_SIZE * 1.25 + NOTE_PADDING * 2;
    assertDerivedSize(height, '/page/notes/cell');
    rowHeights[row] = Math.max(rowHeights[row] ?? 0, height);
    noteCells.set(note.id, { row, column, span, width, height, text: wrapped });
  }
  cursor = MARGIN;
  for (const height of rowHeights) {
    assertDerivedNumber(cursor + height, '/layout/grid'); rowTops.push(cursor); cursor += height + verticalGap;
  }

  const positions: Record<string, Position> = {};
  for (const [id, [row, column]] of entries) {
    const size = sizes.get(id)!;
    positions[id] = {
      x: columnLefts[column] + (columnWidths[column] - size.width) / 2,
      y: rowTops[row] + rowOffsets.get(id)!,
    };
    assertDerivedBox({...size, ...positions[id]}, '/layout/grid');
  }
  for (const [id, note] of noteCells) {
    const positioned = Object.assign(note, {x: columnLefts[note.column], y: rowTops[note.row]});
    assertDerivedBox(positioned, '/page/notes');
  }

  return {
    positions,
    columns: columnWidths.map((width, index) => ({ index, x: columnLefts[index], width })),
    rows: rowHeights.map((height, index) => ({ index, y: rowTops[index], height })),
    noteCells: noteCells as Map<string, GridNote>,
    columnGaps,
    gap: [horizontalGap, verticalGap],
  };
}
