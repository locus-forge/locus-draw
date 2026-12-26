import { renderedTextWidth, wrapNativeText } from '../presentation/cards/text.js';
import type { Box, Position, Size } from '../graph-layout/types.js';
import { readingTreeProblem, type TreeEdge } from '../source/readingTree.js';
import { TREE_PORT_OFFSET, treePortRoute } from './treePort.js';

// Space between a parent and its children: the port stem plus a horizontal
// curve run that keeps a fan of sibling curves readable.
const CURVE_RUN = 46;
// A captioned edge keeps its curve clear of the port button (radius 10) and
// approaches the child in a straight line beneath the caption.
const CAPTIONED_CURVE_RUN = 40;
const CAPTION_MARGIN = 7;

interface TextSlot { role: string; text: string; fontSize: number; fontFamily: number; lineHeight: number }
interface PlacedSlot extends Box { text: string }

function textMetrics(slot: Omit<TextSlot, 'role'>) {
  if (typeof slot.text !== 'string' || !Number.isFinite(slot.fontSize) || slot.fontSize <= 0 ||
      !Number.isFinite(slot.lineHeight) || slot.lineHeight <= 0 || !Number.isFinite(slot.fontSize * slot.lineHeight))
    throw new RangeError('Tree text needs finite positive font and line dimensions.');
  return (text: string, size: number) => renderedTextWidth(text, size, slot.fontFamily);
}

/** Reserve enough space for ordinary words before falling back to grapheme wrapping. */
export function compactTreeCaption(slot: Omit<TextSlot, 'role'>) {
  const measure = textMetrics(slot);
  const longestWord = Math.max(0, ...slot.text.split(/\s+/u).map(word => measure(word, slot.fontSize)));
  const width = Math.max(80, Math.min(155, Math.ceil(longestWord)));
  const text = wrapNativeText(slot.text, width, slot.fontSize, measure);
  const lines = text.split('\n');
  return { text, width: Math.ceil(Math.max(...lines.map(line => measure(line, slot.fontSize)))),
    height: lines.length * slot.lineHeight * slot.fontSize };
}

/** Fit the original text runs at their installed font sizes. */
export function compactTreeCard(slots: readonly TextSlot[], originalWidth: number) {
  if (!Number.isFinite(originalWidth) || originalWidth <= 12) throw new RangeError('A compact tree card needs positive content width inside its padding.');
  const padding = 6;
  const width = originalWidth, inner = width - 2 * padding;
  const parts = new Map<string, PlacedSlot>();
  let bottom = padding;
  const order = new Map(['name', 'technology', 'responsibility', 'tag'].map((role, i) => [role, i]));
  const ordered = [...slots].sort((a, b) => (order.get(a.role) ?? 4) - (order.get(b.role) ?? 4));
  for (const slot of ordered) {
    const measure = textMetrics(slot);
    const text = wrapNativeText(slot.text, inner, slot.fontSize, measure);
    const lines = text.split('\n');
    const runWidth = Math.ceil(Math.max(...lines.map(l => measure(l, slot.fontSize))));
    if (runWidth > inner) throw new RangeError('The narrow card cannot fit a complete glyph at the installed font size.');
    const height = lines.length * slot.fontSize * slot.lineHeight;
    const name = parts.get('name');
    const sameRow = slot.role === 'technology' && lines.length === 1 && name && !name.text.includes('\n') && name.width + 8 + runWidth <= inner;
    const y = sameRow ? name.y + Math.max(0, (name.height - height) / 2) : bottom;
    parts.set(slot.role, { text, width: runWidth, height, x: sameRow ? width - padding - runWidth : padding, y });
    bottom = Math.max(bottom, y + height + 2);
  }
  return { width, height: bottom - 2 + padding, parts };
}

interface Branch extends TreeEdge { caption?: Size }
interface TreeNode extends Size { id: string }
interface Placement { boxes: Map<string, Box>; routes: Map<string, { points: number[][]; caption?: Position }> }

/**
 * Pack sibling intervals around the current ancestor path. All geometry is in scene units.
 * Each route is a polyline: a stem to the parent's port, then sampled cubic points.
 */
export function layoutCompactTree(rootId: string, nodes: readonly TreeNode[], edges: readonly Branch[],
  collapsed: ReadonlySet<string>, pins: ReadonlyMap<string, Position> = new Map(), origin: Position = {x: 0, y: 0}): Placement {
  const problem = readingTreeProblem({ rootId, edgeIds: edges.map(e => e.id) }, nodes.map(n => n.id), edges);
  if (problem) throw new Error(problem);
  const finiteSize = (size: Size) => Number.isFinite(size.width) && size.width > 0 && Number.isFinite(size.height) && size.height > 0;
  if (!Number.isFinite(origin.x) || !Number.isFinite(origin.y) || nodes.some(n => !finiteSize(n)) ||
      edges.some(e => e.caption && !finiteSize(e.caption)))
    throw new RangeError('Tree boxes and captions need finite positive dimensions and a finite origin.');
  const byId = new Map(nodes.map(n => [n.id, n]));
  const children = new Map(nodes.map(n => [n.id, [] as Branch[]]));
  const incoming = new Map(edges.map(e => [e.to, e]));
  for (const edge of edges) children.get(edge.from)!.push(edge);
  if (pins.size) {
    const pathParents = new Set<string>();
    for (const [id, position] of pins) {
      const parent = incoming.get(id)?.from;
      if (!byId.has(id) || !Number.isFinite(position.x) || !Number.isFinite(position.y) ||
          (parent !== undefined && (!pins.has(parent) || pathParents.has(parent) || collapsed.has(parent))))
        throw new Error('Pins must form a visible path from the root to one selected card.');
      if (parent !== undefined) pathParents.add(parent);
    }
  }
  const left = new Map<string, number>();
  function columns(id: string, x: number) {
    left.set(id, x);
    for (const e of children.get(id)!) {
      const gapX = TREE_PORT_OFFSET + (e.caption ? CAPTIONED_CURVE_RUN + e.caption.width + 2 * CAPTION_MARGIN : CURVE_RUN);
      columns(e.to, x + byId.get(id)!.width + gapX);
    }
  }
  columns(rootId, origin.x);
  for (const [id, position] of pins) if (position.x !== left.get(id))
    throw new RangeError('A pinned card must retain its horizontal position from the same tree layout.');
  const gap = 12, boxes = new Map<string, Box>(), routes: Placement['routes'] = new Map();
  // Local intervals make a normal branch movable as a unit; pinned branches carry world Y.
  interface Band { id: string; y: number; top: number; bottom: number; offset: number; children: Band[] }
  function pack(id: string): Band {
    const n = byId.get(id)!, pinned = pins.get(id);
    const y = pinned?.y ?? -n.height / 2;
    const caption = incoming.get(id)?.caption;
    const ownTop = Math.min(y, y + n.height / 2 - (caption ? caption.height + 5 : 0));
    const bands = (collapsed.has(id) ? [] : children.get(id)!).map(e => pack(e.to));
    const fixed = bands.findIndex(b => pins.has(b.id));
    // Keep the adjacent sibling's own heading next to the selected branch. A
    // tall sibling's children can still occupy the rest of its reserved band.
    if (fixed >= 0) bands.forEach((band, index) => {
      if (index === fixed || !band.children.length) return;
      const siblingHeight = byId.get(band.id)!.height;
      const label = incoming.get(band.id)?.caption;
      const labelInset = label ? Math.max(0, label.height + 5 - siblingHeight / 2) : 0;
      band.y = index < fixed ? band.bottom - siblingHeight : band.top + labelInset;
    });
    const span = bands.reduce((s, b) => s + b.bottom - b.top, 0) + Math.max(0, bands.length - 1) * gap;
    let cursor = fixed < 0 ? y + (n.height - span) / 2 : bands[fixed].top;
    for (let i = fixed - 1; i >= 0; i--) {
      const b = bands[i]; b.offset = cursor - gap - b.bottom; cursor = b.top + b.offset;
    }
    if (fixed >= 0) cursor = bands[fixed].bottom + gap;
    for (let i = fixed + 1; i < bands.length; i++) {
      const b = bands[i]; b.offset = cursor - b.top; cursor = b.bottom + b.offset + gap;
    }
    return { id, y, top: Math.min(ownTop, ...bands.map(b => b.top + b.offset)),
      bottom: Math.max(y + n.height, ...bands.map(b => b.bottom + b.offset)), offset: 0, children: bands };
  }
  function place(b: Band, shift: number) {
    const n = byId.get(b.id)!, x = pins.get(b.id)?.x ?? left.get(b.id)!;
    boxes.set(b.id, {x, y: b.y + shift, width: n.width, height: n.height});
    for (const child of b.children) place(child, shift + child.offset);
  }
  const root = pack(rootId);
  place(root, pins.has(rootId) ? 0 : origin.y - root.top);
  // Every child edge leaves its parent through one shared port (see treePort.ts).
  for (const [id, box] of boxes) {
    for (const edge of children.get(id)!) {
      const child = boxes.get(edge.to);
      if (!child) continue;
      const caption = edge.caption;
      const points = treePortRoute(box, child, { leadIn: caption ? caption.width + 2 * CAPTION_MARGIN : 0 });
      const endY = child.y + child.height / 2;
      routes.set(edge.id, { points, ...(caption && { caption: { x: child.x - CAPTION_MARGIN - caption.width, y: endY - 5 - caption.height } }) });
    }
  }
  return { boxes, routes };
}
