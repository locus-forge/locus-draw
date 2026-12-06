import type { Box, Position, Size } from '../graph-layout/types.js';
import type { WorkBudget } from '../limits.js';
import type { DrawingModel, DrawLayout } from '../scene/types.js';
import type { Area } from './types.js';
import { DRAW_RESOURCE_LIMITS as LIMITS, createWorkBudget, requireWorkBudget, resourceLimit, assertDerivedBox, assertDerivedNumber, assertDerivedSize } from '../limits.js';
import { BUILD_FIT, C4_REFERENCE_PROFILE, isDiagramPresentationProfile } from './profiles.js';
import { relationLabelMetrics, wrapRelationLabel } from './relationLabels.js';
import { wrapText } from '../graph-layout/index.js';
import { wrapPresentationText } from './cards/text.js';

const MARGIN = 80;
const NOTE_FONT_SIZE = 14;
export const GRID_NOTE_PADDING = 10;
const NOTE_PADDING = GRID_NOTE_PADDING;
const AREA_HORIZONTAL_CLEARANCE = 24;
const AREA_VERTICAL_CLEARANCE = 36;
const AREA_HORIZONTAL_OVERLAP_MARGIN = 4;

const lines = (text: string) => String(text).replace(/\r\n?/gu, '\n').split('\n').length;
const overlapsHorizontal = (aLeft: number, aRight: number, bLeft: number, bRight: number) =>
  aLeft < bRight + AREA_HORIZONTAL_OVERLAP_MARGIN && bLeft < aRight + AREA_HORIZONTAL_OVERLAP_MARGIN;

type GridAreaSpan = {
  area: Area;
  minRow: number;
  maxRow: number;
  minCol: number;
  maxCol: number;
  leftOverhang: number;
  subtreeDepth: number;
  children: GridAreaSpan[];
};

type GridAreaGeometry = GridAreaSpan & {
  left: number;
  right: number;
  width: number;
  topInset: number;
  topOverhang: number;
};

/** Resolve declarative cells after card measurement without persisting coordinates. */
/** Public calls own a fresh budget; the third argument is internal forwarding only. */
type GridNote = Box & { row: number; column: number; span: number; text: string };
export type GridLayout = Omit<NonNullable<DrawLayout['grid']>, 'noteCells'> & { noteCells: Map<string, GridNote> };

export function resolveGridLayout(model: Pick<DrawingModel, 'layout' | 'edges' | 'page' | 'presentationProfile' | 'handwritten' | 'savedLegacyBullets'>, sizes: ReadonlyMap<string, Size>,
  _internalOptions?: { budget?: WorkBudget; widenBoundaries?: boolean; widenAreas?: boolean }): GridLayout {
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
  const diagramProfile = isDiagramPresentationProfile(model.presentationProfile);
  if (!model.layout?.grid?.gap && diagramProfile) {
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
  const rowGaps = Array.from({ length: rowCount - 1 }, () => verticalGap);
  if (internal.widenBoundaries !== false && model.layout?.grid?.gap && diagramProfile) {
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
  if (diagramProfile) for (const edge of model.edges) {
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

  const areas = model.layout?.areas ?? [];
  const widenAreas = (internal.widenAreas ?? internal.widenBoundaries) !== false && areas.length > 0;
  const areaSidePad = diagramProfile ? 24 : 32;
  const areaBottomPad = diagramProfile ? 24 : 32;
  const areaMinWidth = diagramProfile ? 208 : 0;
  const orderedAreas: GridAreaSpan[] = [];
  const areaSpanById = new Map<string, GridAreaSpan | null>();
  const attachedNotesByArea = new Map<string, typeof notes>();

  if (widenAreas) {
    budget.list(areas.length, '/layout/areas');
    budget.charge('values', areas.length * 4, '/layout/areas');
    const areaById = new Map<string, Area>();
    const childrenByParent = new Map<string, Area[]>();
    for (const area of areas) {
      areaById.set(area.id, area);
      if (area.parentId) {
        let list = childrenByParent.get(area.parentId);
        if (!list) childrenByParent.set(area.parentId, list = []);
        list.push(area);
      }
    }
    for (const area of areas) {
      const ancestors = new Set([area.id]);
      let parentId = area.parentId;
      while (parentId !== undefined) {
        budget.charge('comparisons', 1, '/layout/areas');
        if (ancestors.size >= LIMITS.areaDepth || ancestors.has(parentId))
          resourceLimit('/layout/areas', 'Area nesting exceeds the allowed depth or contains a cycle.');
        ancestors.add(parentId);
        parentId = areaById.get(parentId)?.parentId;
      }
    }
    if (diagramProfile) for (const note of notes) {
      if (!note.area) continue;
      if (!Array.isArray(note.cell) && !(note.below && cells[note.below])) continue;
      let list = attachedNotesByArea.get(note.area);
      if (!list) attachedNotesByArea.set(note.area, list = []);
      list.push(note);
    }
    const visitArea = (area: Area): GridAreaSpan | null => {
      if (areaSpanById.has(area.id)) return areaSpanById.get(area.id)!;
      const children: GridAreaSpan[] = [];
      let subtreeDepth = 0;
      for (const child of childrenByParent.get(area.id) ?? []) {
        const resolved = visitArea(child);
        if (resolved) {
          children.push(resolved);
          subtreeDepth = Math.max(subtreeDepth, resolved.subtreeDepth + 1);
        }
      }
      if (subtreeDepth >= LIMITS.areaDepth)
        resourceLimit('/layout/areas', 'Area nesting exceeds the allowed depth or contains a cycle.');
      budget.list(area.nodeIds.length, '/layout/areas');
      budget.charge('values', area.nodeIds.length, '/layout/areas');
      let minRow = Infinity, maxRow = -Infinity, minCol = Infinity, maxCol = -Infinity;
      const leftMembers: { col: number; overhang: number }[] = [];
      for (const id of area.nodeIds) {
        const cell = cells[id];
        if (!cell) continue;
        const [r, c] = cell;
        minRow = Math.min(minRow, r); maxRow = Math.max(maxRow, r);
        minCol = Math.min(minCol, c); maxCol = Math.max(maxCol, c);
        leftMembers.push({ col: c, overhang: areaSidePad - (columnWidths[c] - sizes.get(id)!.width) / 2 });
      }
      for (const note of attachedNotesByArea.get(area.id) ?? []) {
        if (Array.isArray(note.cell)) {
          const [r, c, declaredSpan] = note.cell, span = declaredSpan ?? 1;
          minRow = Math.min(minRow, r); maxRow = Math.max(maxRow, r);
          minCol = Math.min(minCol, c); maxCol = Math.max(maxCol, c + span - 1);
          leftMembers.push({ col: c, overhang: areaSidePad });
        } else if (note.below && cells[note.below]) {
          const [r, c] = cells[note.below];
          minRow = Math.min(minRow, r); maxRow = Math.max(maxRow, r);
          minCol = Math.min(minCol, c); maxCol = Math.max(maxCol, c);
          leftMembers.push({ col: c, overhang: areaSidePad - (columnWidths[c] - sizes.get(note.below)!.width) / 2 });
        }
      }
      for (const child of children) {
        minRow = Math.min(minRow, child.minRow); maxRow = Math.max(maxRow, child.maxRow);
        minCol = Math.min(minCol, child.minCol); maxCol = Math.max(maxCol, child.maxCol);
        leftMembers.push({ col: child.minCol, overhang: child.leftOverhang + areaSidePad });
      }
      if (!Number.isFinite(minRow)) {
        areaSpanById.set(area.id, null);
        return null;
      }
      let leftOverhang = -Infinity;
      for (const member of leftMembers) if (member.col === minCol) leftOverhang = Math.max(leftOverhang, member.overhang);
      const span: GridAreaSpan = { area, minRow, maxRow, minCol, maxCol, leftOverhang, subtreeDepth, children };
      areaSpanById.set(area.id, span);
      orderedAreas.push(span);
      return span;
    };
    for (const area of areas) visitArea(area);
  }

  const columnLefts: number[] = [], rowTops: number[] = [];
  const areaHoriz = new Map<string, { left: number; right: number; width: number }>();

  if (widenAreas && orderedAreas.length > 0) {
    const areasStartingAtCol = new Map<number, GridAreaSpan[]>();
    const areasEndingAtCol = new Map<number, GridAreaSpan[]>();
    for (const span of orderedAreas) {
      let startList = areasStartingAtCol.get(span.minCol);
      if (!startList) areasStartingAtCol.set(span.minCol, startList = []);
      startList.push(span);
      let endList = areasEndingAtCol.get(span.maxCol);
      if (!endList) areasEndingAtCol.set(span.maxCol, endList = []);
      endList.push(span);
    }
    const itemsStartingAtCol = new Map<number, { row: number; leftInset: number }[]>();
    const itemsEndingAtCol = new Map<number, { row: number; rightFromColLeft: number }[]>();
    for (const [id, [r, c]] of entries) {
      const size = sizes.get(id)!;
      const leftInset = (columnWidths[c] - size.width) / 2;
      let starts = itemsStartingAtCol.get(c);
      if (!starts) itemsStartingAtCol.set(c, starts = []);
      starts.push({ row: r, leftInset });
      let ends = itemsEndingAtCol.get(c);
      if (!ends) itemsEndingAtCol.set(c, ends = []);
      ends.push({ row: r, rightFromColLeft: leftInset + size.width });
    }
    for (const note of notes) {
      if (!Array.isArray(note.cell)) continue;
      const [r, c, declaredSpan] = note.cell, span = declaredSpan ?? 1;
      let starts = itemsStartingAtCol.get(c);
      if (!starts) itemsStartingAtCol.set(c, starts = []);
      starts.push({ row: r, leftInset: 0 });
      const endCol = c + span - 1;
      let ends = itemsEndingAtCol.get(endCol);
      if (!ends) itemsEndingAtCol.set(endCol, ends = []);
      ends.push({ row: r, rightFromColLeft: columnWidths[endCol] });
    }
    const rowMaxRight = Array.from({ length: rowCount }, () => -Infinity);
    const areaRowMaxRight = Array.from({ length: rowCount }, () => -Infinity);
    for (let c = 0; c < columnCount; c++) {
      let colLeft = MARGIN;
      if (c > 0) {
        const prevRight = columnLefts[c - 1] + columnWidths[c - 1];
        for (const span of areasStartingAtCol.get(c) ?? []) {
          budget.charge('comparisons', span.maxRow - span.minRow + 1, '/layout/areas');
          let maxLeft = -Infinity;
          for (let r = span.minRow; r <= span.maxRow; r++) maxLeft = Math.max(maxLeft, rowMaxRight[r]);
          if (Number.isFinite(maxLeft)) {
            const requiredGap = maxLeft + AREA_HORIZONTAL_CLEARANCE + span.leftOverhang - prevRight;
            if (requiredGap > columnGaps[c - 1]) columnGaps[c - 1] = requiredGap;
          }
          for (let ancestorId = span.area.parentId; ancestorId;) {
            budget.charge('comparisons', 1, '/layout/areas');
            const ancestor = areaSpanById.get(ancestorId);
            if (!ancestor) break;
            if (ancestor.minCol < c) {
              const ancestorMinX = columnLefts[ancestor.minCol] + (areaSidePad - ancestor.leftOverhang);
              const ancestorMinGap = ancestorMinX + span.leftOverhang - prevRight;
              if (ancestorMinGap > columnGaps[c - 1]) columnGaps[c - 1] = ancestorMinGap;
            }
            ancestorId = ancestor.area.parentId;
          }
        }
        for (const item of itemsStartingAtCol.get(c) ?? []) {
          const leftAreaRight = areaRowMaxRight[item.row];
          if (Number.isFinite(leftAreaRight)) {
            const requiredGap = leftAreaRight + AREA_HORIZONTAL_CLEARANCE - item.leftInset - prevRight;
            if (requiredGap > columnGaps[c - 1]) columnGaps[c - 1] = requiredGap;
          }
        }
        colLeft = prevRight + columnGaps[c - 1];
      }
      assertDerivedNumber(colLeft + columnWidths[c], '/layout/grid');
      columnLefts.push(colLeft);
      for (const item of itemsEndingAtCol.get(c) ?? []) {
        rowMaxRight[item.row] = Math.max(rowMaxRight[item.row], colLeft + item.rightFromColLeft);
      }
      // orderedAreas is children-before-parents, so each child is finalized before its parent.
      for (const span of areasEndingAtCol.get(c) ?? []) {
        let minX = Infinity, maxX = -Infinity;
        budget.charge('values', span.area.nodeIds.length, '/layout/areas');
        for (const id of span.area.nodeIds) {
          const cell = cells[id];
          if (!cell) continue;
          const size = sizes.get(id)!;
          const x = columnLefts[cell[1]] + (columnWidths[cell[1]] - size.width) / 2;
          minX = Math.min(minX, x); maxX = Math.max(maxX, x + size.width);
        }
        for (const note of attachedNotesByArea.get(span.area.id) ?? []) {
          if (Array.isArray(note.cell)) {
            const [, nc, declaredSpan] = note.cell, nSpan = declaredSpan ?? 1;
            const endCol = nc + nSpan - 1;
            minX = Math.min(minX, columnLefts[nc]);
            maxX = Math.max(maxX, columnLefts[endCol] + columnWidths[endCol]);
          } else if (note.below && cells[note.below]) {
            const nc = cells[note.below][1], size = sizes.get(note.below)!;
            const x = columnLefts[nc] + (columnWidths[nc] - size.width) / 2;
            minX = Math.min(minX, x); maxX = Math.max(maxX, x + size.width);
          }
        }
        for (const child of span.children) {
          const box = areaHoriz.get(child.area.id)!;
          minX = Math.min(minX, box.left); maxX = Math.max(maxX, box.right);
        }
        const left = minX - areaSidePad;
        const width = Math.max(areaMinWidth, maxX - minX + areaSidePad * 2);
        const right = left + width;
        assertDerivedSize(width, '/layout/areas');
        assertDerivedNumber(right, '/layout/areas');
        areaHoriz.set(span.area.id, { left, right, width });
        budget.charge('values', span.maxRow - span.minRow + 1, '/layout/areas');
        for (let r = span.minRow; r <= span.maxRow; r++) {
          rowMaxRight[r] = Math.max(rowMaxRight[r], right);
          areaRowMaxRight[r] = Math.max(areaRowMaxRight[r], right);
        }
      }
    }
  } else {
    let cursor = MARGIN;
    for (const [index, width] of columnWidths.entries()) {
      assertDerivedNumber(cursor + width, '/layout/grid'); columnLefts.push(cursor); cursor += width + (columnGaps[index] ?? 0);
    }
  }

  const wrapOptions = model.savedLegacyBullets ? { legacyBullets: true } : undefined;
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
      : wrapText(note.text, noteWidth, NOTE_FONT_SIZE, undefined, wrapOptions);
    const height = lines(wrapped) * NOTE_FONT_SIZE * 1.25 + NOTE_PADDING * 2;
    assertDerivedSize(height, '/page/notes/cell');
    rowHeights[row] = Math.max(rowHeights[row] ?? 0, height);
    noteCells.set(note.id, { row, column, span, width, height, text: wrapped });
  }

  if (widenAreas && orderedAreas.length > 0) {
    const belowNoteHeights = new Map<string, number>();
    const belowNotesByTarget = new Map<string, { height: number }[]>();
    for (const [noteIndex, note] of notes.entries()) {
      if (Array.isArray(note.cell) || !note.below || !cells[note.below]) continue;
      budget.text(note.text, `/page/notes/${noteIndex}/text`);
      const targetWidth = sizes.get(note.below)!.width;
      const wrapped = diagramProfile
        ? wrapPresentationText(model, note.text, targetWidth, NOTE_FONT_SIZE)
        : wrapText(note.text, targetWidth, NOTE_FONT_SIZE, undefined, wrapOptions);
      const height = lines(wrapped) * NOTE_FONT_SIZE * 1.25;
      assertDerivedSize(height, '/page/notes');
      belowNoteHeights.set(note.id, height);
      let list = belowNotesByTarget.get(note.below);
      if (!list) belowNotesByTarget.set(note.below, list = []);
      list.push({ height });
    }

    const areaGeomById = new Map<string, GridAreaGeometry>();
    const areasStartingAtRow = new Map<number, GridAreaGeometry[]>();
    const areasEndingAtRow = new Map<number, GridAreaGeometry[]>();
    for (const span of orderedAreas) {
      const horiz = areaHoriz.get(span.area.id)!;
      const textWidth = Math.max(1, horiz.width - 48);
      let topInset: number;
      if (diagramProfile) {
        const areaNotes = span.area.notes ?? [];
        budget.list(areaNotes.length, '/layout/areas');
        const texts = [
          { text: span.area.title, size: 18 },
          ...(span.area.subtitle ? [{ text: span.area.subtitle, size: 13 }] : []),
          ...areaNotes.map(note => ({ text: note.text, size: 13 })),
        ];
        budget.charge('values', texts.length, '/layout/areas');
        const headerHeight = texts.reduce((height, item, index) => {
          budget.text(item.text, '/layout/areas');
          budget.charge('comparisons', item.text.length, '/layout/areas');
          return height + (index ? 6 : 0) + lines(wrapPresentationText(model, item.text, textWidth, item.size)) * item.size * 1.25;
        }, 0);
        topInset = headerHeight + 40;
      } else {
        budget.text(span.area.title, '/layout/areas');
        budget.charge('comparisons', span.area.title.length, '/layout/areas');
        const headerHeight = lines(wrapText(span.area.title, textWidth, 24, undefined, wrapOptions)) * 24 * 1.25 + 28;
        topInset = headerHeight + 24;
      }
      assertDerivedSize(topInset, '/layout/areas');

      let minMemberTopOffset = Infinity;
      budget.charge('values', span.area.nodeIds.length, '/layout/areas');
      for (const id of span.area.nodeIds) {
        const cell = cells[id];
        if (cell && cell[0] === span.minRow) minMemberTopOffset = Math.min(minMemberTopOffset, rowOffsets.get(id)!);
      }
      for (const note of attachedNotesByArea.get(span.area.id) ?? []) {
        if (Array.isArray(note.cell) && note.cell[0] === span.minRow) {
          minMemberTopOffset = Math.min(minMemberTopOffset, 0);
        } else if (note.below && cells[note.below]?.[0] === span.minRow) {
          minMemberTopOffset = Math.min(minMemberTopOffset, rowOffsets.get(note.below)! + sizes.get(note.below)!.height + 12);
        }
      }
      for (const child of span.children) {
        if (child.minRow === span.minRow) {
          minMemberTopOffset = Math.min(minMemberTopOffset, -areaGeomById.get(child.area.id)!.topOverhang);
        }
      }
      const topOverhang = topInset - minMemberTopOffset;
      const geom: GridAreaGeometry = { ...span, ...horiz, topInset, topOverhang };
      areaGeomById.set(span.area.id, geom);
      let startList = areasStartingAtRow.get(span.minRow);
      if (!startList) areasStartingAtRow.set(span.minRow, startList = []);
      startList.push(geom);
      let endList = areasEndingAtRow.get(span.maxRow);
      if (!endList) areasEndingAtRow.set(span.maxRow, endList = []);
      endList.push(geom);
    }

    const nodesByRow = new Map<number, [string, number][]>();
    for (const [id, [r, c]] of entries) {
      let list = nodesByRow.get(r);
      if (!list) nodesByRow.set(r, list = []);
      list.push([id, c]);
    }
    const cellNotesByRow = new Map<number, Omit<GridNote, 'x' | 'y'>[]>();
    for (const note of noteCells.values()) {
      let list = cellNotesByRow.get(note.row);
      if (!list) cellNotesByRow.set(note.row, list = []);
      list.push(note);
    }

    const upperItems: { left: number; right: number; bottom: number }[] = [];
    const exitedAreas: { left: number; right: number; bottom: number }[] = [];
    const areaBottom = new Map<string, number>();

    for (let r = 0; r < rowCount; r++) {
      if (r > 0) {
        const prevRowBottom = rowTops[r - 1] + rowHeights[r - 1];
        for (const area of areasStartingAtRow.get(r) ?? []) {
          budget.charge('comparisons', upperItems.length + exitedAreas.length, '/layout/areas');
          let maxUpperBottom = -Infinity;
          for (const upper of upperItems) {
            if (overlapsHorizontal(upper.left, upper.right, area.left, area.right)) {
              maxUpperBottom = Math.max(maxUpperBottom, upper.bottom);
            }
          }
          for (const exited of exitedAreas) {
            if (overlapsHorizontal(exited.left, exited.right, area.left, area.right)) {
              maxUpperBottom = Math.max(maxUpperBottom, exited.bottom);
            }
          }
          if (Number.isFinite(maxUpperBottom)) {
            const requiredGap = maxUpperBottom + AREA_VERTICAL_CLEARANCE + area.topOverhang - prevRowBottom;
            if (requiredGap > rowGaps[r - 1]) rowGaps[r - 1] = requiredGap;
          }
          for (let ancestorId = area.area.parentId; ancestorId;) {
            budget.charge('comparisons', 1, '/layout/areas');
            const ancestor = areaGeomById.get(ancestorId);
            if (!ancestor) break;
            if (ancestor.minRow < r) {
              const ancestorMinY = rowTops[ancestor.minRow] + (ancestor.topInset - ancestor.topOverhang);
              const ancestorMinGap = ancestorMinY + area.topOverhang - prevRowBottom;
              if (ancestorMinGap > rowGaps[r - 1]) rowGaps[r - 1] = ancestorMinGap;
            }
            ancestorId = ancestor.area.parentId;
          }
        }
        if (exitedAreas.length > 0) {
          for (const [id, c] of nodesByRow.get(r) ?? []) {
            const size = sizes.get(id)!;
            const left = columnLefts[c] + (columnWidths[c] - size.width) / 2, right = left + size.width;
            const offset = rowOffsets.get(id)!;
            budget.charge('comparisons', exitedAreas.length, '/layout/areas');
            for (const exited of exitedAreas) {
              if (overlapsHorizontal(exited.left, exited.right, left, right)) {
                const requiredGap = exited.bottom + AREA_VERTICAL_CLEARANCE - offset - prevRowBottom;
                if (requiredGap > rowGaps[r - 1]) rowGaps[r - 1] = requiredGap;
              }
            }
          }
          for (const note of cellNotesByRow.get(r) ?? []) {
            const left = columnLefts[note.column], right = left + note.width;
            budget.charge('comparisons', exitedAreas.length, '/layout/areas');
            for (const exited of exitedAreas) {
              if (overlapsHorizontal(exited.left, exited.right, left, right)) {
                const requiredGap = exited.bottom + AREA_VERTICAL_CLEARANCE - prevRowBottom;
                if (requiredGap > rowGaps[r - 1]) rowGaps[r - 1] = requiredGap;
              }
            }
          }
        }
      }
      const rowTop = r === 0 ? MARGIN : rowTops[r - 1] + rowHeights[r - 1] + rowGaps[r - 1];
      assertDerivedNumber(rowTop + rowHeights[r], '/layout/grid');
      rowTops.push(rowTop);

      for (const [id, c] of nodesByRow.get(r) ?? []) {
        const size = sizes.get(id)!;
        const left = columnLefts[c] + (columnWidths[c] - size.width) / 2, right = left + size.width;
        const bottom = rowTop + rowOffsets.get(id)! + size.height;
        upperItems.push({ left, right, bottom });
        for (const below of belowNotesByTarget.get(id) ?? []) {
          upperItems.push({ left, right, bottom: bottom + 12 + below.height });
        }
      }
      for (const note of cellNotesByRow.get(r) ?? []) {
        const left = columnLefts[note.column], right = left + note.width;
        upperItems.push({ left, right, bottom: rowTop + note.height - NOTE_PADDING * 2 });
      }
      // orderedAreas is children-before-parents, so each child's bottom is finalized before its parent.
      for (const area of areasEndingAtRow.get(r) ?? []) {
        let maxY = -Infinity;
        budget.charge('values', area.area.nodeIds.length, '/layout/areas');
        for (const id of area.area.nodeIds) {
          const cell = cells[id];
          if (!cell) continue;
          maxY = Math.max(maxY, rowTops[cell[0]] + rowOffsets.get(id)! + sizes.get(id)!.height);
        }
        for (const note of attachedNotesByArea.get(area.area.id) ?? []) {
          if (Array.isArray(note.cell)) {
            const placed = noteCells.get(note.id);
            if (placed) maxY = Math.max(maxY, rowTops[placed.row] + placed.height - NOTE_PADDING * 2);
          } else if (note.below && cells[note.below]) {
            const targetRow = cells[note.below][0];
            const noteHeight = belowNoteHeights.get(note.id) ?? 0;
            maxY = Math.max(maxY, rowTops[targetRow] + rowOffsets.get(note.below)! + sizes.get(note.below)!.height + 12 + noteHeight);
          }
        }
        for (const child of area.children) {
          maxY = Math.max(maxY, areaBottom.get(child.area.id)!);
        }
        const bottom = maxY + areaBottomPad;
        assertDerivedNumber(bottom, '/layout/areas');
        areaBottom.set(area.area.id, bottom);
        exitedAreas.push({ left: area.left, right: area.right, bottom });
      }
    }
  } else {
    let cursor = MARGIN;
    for (const [index, height] of rowHeights.entries()) {
      assertDerivedNumber(cursor + height, '/layout/grid'); rowTops.push(cursor); cursor += height + (rowGaps[index] ?? 0);
    }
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
    rowGaps,
    gap: [horizontalGap, verticalGap],
  };
}
