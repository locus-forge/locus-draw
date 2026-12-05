import { isModernProfile } from './profiles.js';
import { matchesPresentationFont } from "../scene/handwritten.js";
import type { AreaBox, Box, Point, Size } from '../graph-layout/types.js';
import type { WorkBudget } from '../limits.js';
import type { DrawingModel, SceneElementView } from '../scene/types.js';
import type { MeasuredRoute } from './routeGeometry.js';
import type { Area, ElementReporter, ProtectedPart, SizedElement } from './types.js';

type AreaHint = {
  node?: string;
  row?: string[];
  column?: string[];
  lane?: string[];
  place?: string;
  below?: string;
  rightOf?: string;
};
type PresentedArea = Box & {
  headerHeight: number;
  id?: string;
  text?: string;
  title?: string;
  subtitle?: string | null;
  notes?: { id: string; text: string; visible: string }[];
  pageNotes?: { id: string; text: string; visible: string }[];
};

import {createWorkBudget, LayoutResourceError} from '../limits.js';
import { stableSeed, semanticElementId } from './identity.js';
import { matchesNativeText } from './nativePresentation.js';
import { wrapPresentationText } from './cards/text.js';
import { areaGeometry as sharedAreaGeometry, areaGeometries as sharedAreaGeometries } from '../graph-layout/index.js';
import { C4_REFERENCE_PROFILE, EDITORIAL_V5_PROFILE, isDiagramPresentationProfile } from '../presentation/profiles.js';
import { RouteGeometryError, measureRoute, absoluteRoutePoints, segmentEntersBox, routeSegments } from './routeGeometry.js';
import { modelCardTemplate } from './cards/template.js';
import { nodeSize } from './layout.js';
import { paintedTextLines } from './layoutDiagnostics.js';

export const areaElementId = (model: { id: string }, id: string, role: string) => `lm:area:${encodeURIComponent(model.id)}:${encodeURIComponent(id)}:${role}`;
export const areaGroupId = (model: { id: string }, id: string) => areaElementId(model, id, 'group');
const pageNoteElementId = (model: { id: string }, id: string) => `lm:page:${encodeURIComponent(model.id)}:note:${encodeURIComponent(id)}`;
const inside = (outer: SceneElementView, inner: SceneElementView | undefined) => inner && inner.x >= outer.x - 1 && inner.y >= outer.y - 1
  && inner.x + inner.width! <= outer.x + outer.width! + 1 && inner.y + inner.height! <= outer.y + outer.height! + 1;
const mapping = (_input: DrawingModel, subjectId: string, role: string) => ({kind:'page' as const,subjectId,role});
const lineHeight = (text: string, fontSize: number) => text.split('\n').length * fontSize * 1.25;
export const ROUTE_DETOUR_WARN_RATIO = 4;
export const ADJACENT_DETOUR_WARN_RATIO = 2.5;
export const TIGHT_CORRIDOR_MIN_SUBSPAN = 64;
const AUTO_AREA_ROW_GAP = 128;
const AUTO_AREA_RANK_GAP = 168;

/** Retained for the structured DSL's spacing contract. */
export function areaGeometry(title: string, members: Box[]) {
  return sharedAreaGeometry(title, members, { fontSize: 24, lineHeight: 1.25 });
}

export function canonicalAutoAreaGeometries(model: DrawingModel): Map<string, Size & { headerHeight: number }> {
  if (model.layout?.mode !== 'auto') return new Map();
  const areas = model.layout?.areas ?? [], byId = new Map(areas.map(area => [area.id, area]));
  const template = modelCardTemplate(model), nodeSizes = new Map(model.nodes.map(node => [node.id,
    nodeSize(node, model.layout?.family ?? 'semantic', false, template)]));
  const hints: readonly AreaHint[] = model.layout?.hints ?? [];
  const rankNodeBoxes = (nodeIds: readonly string[]) => {
    const ids = new Set(nodeIds), parent = new Map(nodeIds.map(id => [id, id]));
    const find = (id: string): string => {
      if (parent.get(id) !== id) parent.set(id, find(parent.get(id)!));
      return parent.get(id)!;
    };
    const union = (left: string, right: string) => { const a = find(left), b = find(right); if (a !== b) parent.set(b, a); };
    for (const hint of hints) if (Array.isArray(hint.row)) {
      const members = hint.row.filter(id => ids.has(id));
      for (const id of members.slice(1)) union(members[0], id);
    }
    const groups = new Map<string, string[]>();
    for (const id of nodeIds) {
      const root = find(id);
      if (!groups.has(root)) groups.set(root, []);
      groups.get(root)!.push(id);
    }
    const adjacency = new Map([...groups.keys()].map(id => [id, new Set<string>()]));
    const indegree = new Map([...groups.keys()].map(id => [id, 0]));
    const addRankEdge = (fromId: string, toId: string) => {
      if (!ids.has(fromId) || !ids.has(toId)) return;
      const from = find(fromId), to = find(toId);
      if (from !== to && !adjacency.get(from)!.has(to)) {
        adjacency.get(from)!.add(to); indegree.set(to, indegree.get(to)! + 1);
      }
    };
    for (const edge of model.edges) addRankEdge(edge.from, edge.to);
    for (const hint of hints) {
      const vertical = Array.isArray(hint.column) ? hint.column
        : model.layout?.direction !== 'LR' && Array.isArray(hint.lane) ? hint.lane : null;
      if (vertical) for (let index = 1; index < vertical.length; index += 1) addRankEdge(vertical[index - 1], vertical[index]);
      if (typeof hint.node === 'string' && typeof hint.below === 'string') addRankEdge(hint.below, hint.node);
    }
    const top = hints.filter(hint => hint.place === 'top' && ids.has(hint.node!)).map(hint => hint.node!);
    const bottom = hints.filter(hint => hint.place === 'bottom' && ids.has(hint.node!)).map(hint => hint.node!);
    const middle = nodeIds.filter(id => !top.includes(id) && !bottom.includes(id));
    for (const from of top) for (const to of [...middle, ...bottom]) addRankEdge(from, to);
    for (const from of middle) for (const to of bottom) addRankEdge(from, to);
    const ready = [...groups.keys()].filter(id => indegree.get(id) === 0), rank = new Map(ready.map(id => [id, 0]));
    for (let cursor = 0; cursor < ready.length; cursor += 1) for (const next of adjacency.get(ready[cursor])!) {
      rank.set(next, Math.max(rank.get(next) ?? 0, (rank.get(ready[cursor]) ?? 0) + 1));
      indegree.set(next, indegree.get(next)! - 1);
      if (indegree.get(next) === 0) ready.push(next);
    }
    const cyclic = [...groups.keys()].filter(id => !rank.has(id));
    const maxRank = Math.max(-1, ...rank.values());
    for (const [index, id] of cyclic.entries()) rank.set(id, maxRank + 1 + index);
    const rows = new Map<number, string[]>();
    for (const [root, members] of groups) {
      const value = rank.get(root) ?? 0;
      if (!rows.has(value)) rows.set(value, []);
      rows.get(value)!.push(...members);
    }
    const cycleWidth = cyclic.length ? nodeIds.reduce((sum, id) => sum + nodeSizes.get(id)!.width, 0)
      + Math.max(0, nodeIds.length - 1) * AUTO_AREA_ROW_GAP : 0;
    return [...rows.entries()].sort(([left], [right]) => left - right).map(([, members]) => ({
      width: Math.max(cycleWidth, members.reduce((sum, id) => sum + nodeSizes.get(id)!.width, 0)
        + Math.max(0, members.length - 1) * AUTO_AREA_ROW_GAP),
      height: Math.max(...members.map(id => nodeSizes.get(id)!.height)),
    }));
  };
  const result = new Map<string, Size & { headerHeight: number }>(), visit = (area: Area): Size & { headerHeight: number } => {
    if (result.has(area.id)) return result.get(area.id)!;
    const ranks = rankNodeBoxes(area.nodeIds), children = areas.filter(child => child.parentId === area.id).map(visit);
    const belowNotes = (model.page?.notes ?? []).filter(note => note.area === area.id && note.below).map(note => {
        const target = nodeSizes.get(note.below!), width = target?.width ?? 208;
        return { width, height: lineHeight(wrapPresentationText(model, note.text, width, 14), 14) };
      });
    const blocks = [...ranks, ...children, ...belowNotes];
    const touchesArea = (hint: AreaHint) => area.nodeIds.includes(hint.node!)
      || (['row', 'column', 'lane'] as const).some(key => hint[key]?.some(id => area.nodeIds.includes(id)));
    const span = (ids: readonly string[]) => ids.reduce((sum, id) => sum + nodeSizes.get(id)!.width, 0)
      + Math.max(0, ids.length - 1) * AUTO_AREA_ROW_GAP;
    const verticalGroups = hints.flatMap(hint => {
      const sequence = Array.isArray(hint.column) ? hint.column
        : model.layout?.direction !== 'LR' && Array.isArray(hint.lane) ? hint.lane : null;
      if (sequence) return [sequence.filter(id => area.nodeIds.includes(id))];
      if (typeof hint.node === 'string' && typeof hint.below === 'string') return [[hint.below, hint.node]
        .filter(id => area.nodeIds.includes(id))];
      return [];
    });
    const placedVertical = hints.filter(hint => area.nodeIds.includes(hint.node!) && ['top', 'bottom'].includes(hint.place!))
      .map(hint => hint.node!);
    if (placedVertical.length) verticalGroups.push(placedVertical);
    const verticalHintSpan = Math.max(0, ...verticalGroups.filter(group => group.length > 1).map(span));
    const explicitHorizontal = hints.some(hint => touchesArea(hint)
      && (typeof hint.rightOf === 'string' || ['left', 'right'].includes(hint.place!)));
    const globalVertical = hints.some(hint => area.nodeIds.includes(hint.node!) && ['top', 'bottom'].includes(hint.place!));
    const globalHorizontalSpan = model.nodes.reduce((sum, node) => sum + nodeSizes.get(node.id)!.width, 0)
      + Math.max(0, model.nodes.length - 1) * AUTO_AREA_ROW_GAP;
    const horizontalSpan = explicitHorizontal || globalVertical ? globalHorizontalSpan : verticalHintSpan;
    const width = Math.max(208, horizontalSpan + 48, Math.max(160, ...blocks.map(member => member.width!)) + 48);
    const textWidth = width - 48;
    const headerHeight = lineHeight(wrapPresentationText(model, area.title, textWidth, 18), 18)
      + (area.subtitle ? 6 + lineHeight(wrapPresentationText(model, area.subtitle, textWidth, 13), 13) : 0)
      + (area.notes ?? []).reduce((sum, note) => sum + 6 + lineHeight(wrapPresentationText(model, note.text, textWidth, 13), 13), 0)
      + (model.page?.notes ?? []).filter(note => note.area === area.id && !note.below)
        .reduce((sum, note) => sum + 6 + lineHeight(wrapPresentationText(model, note.text, textWidth, 14), 14), 0);
    const verticalSpan = globalVertical ? model.nodes.reduce((sum, node) => sum + nodeSizes.get(node.id)!.height, 0)
      + Math.max(0, model.nodes.length - 1) * AUTO_AREA_RANK_GAP
      : blocks.reduce((sum, member) => sum + member.height!, 0) + Math.max(0, blocks.length - 1) * AUTO_AREA_RANK_GAP;
    const height = Math.max(headerHeight + 64, verticalSpan + headerHeight + 64);
    const geometry = { width, height, headerHeight };
    result.set(area.id, geometry); return geometry;
  };
  for (const area of byId.values()) visit(area);
  return result;
}

/** Full protected header band, measured once at the solved final width. */
export function measureAreaHeader(model: DrawingModel, id: string, width: number, budget?: WorkBudget) {
  const area = (model.layout?.areas ?? []).find(area => area.id === id);
  if (!area) throw new TypeError(`Unknown area ${id}.`);
  const texts = [{text:area.title,size:18}, ...(area.subtitle ? [{text:area.subtitle,size:13}] : []),
    ...(area.notes ?? []).map(note=>({text:note.text,size:13})),
    ...(model.page?.notes ?? []).filter(note=>note.area===id&&!note.below).map(note=>({text:note.text,size:14}))];
  budget?.charge('values',texts.length,'/layout/areas');
  return texts.reduce((height,item,index)=> {
    budget?.text(item.text,'/layout/areas');
    budget?.charge('comparisons',item.text.length,'/layout/areas');
    return height+(index?6:0)+lineHeight(wrapPresentationText(model, item.text,width-48,item.size),item.size);
  },32);
}

export function areaStyle(model: Pick<DrawingModel, 'presentationProfile'>, area: Area) {
  const c4 = model.presentationProfile === C4_REFERENCE_PROFILE;
  return {
    strokeColor: isModernProfile(model.presentationProfile) ? '#89A696' : c4 ? '#7A8797' : '#A9AAAE',
    backgroundColor: c4 || area.style === 'outline' ? 'transparent' : isModernProfile(model.presentationProfile) ? '#EBF2ED' : '#F0F0F1',
    fillStyle: 'solid', roughness: 0, opacity: 100, strokeWidth: 1,
    strokeStyle: c4 || area.style === 'dashed' ? 'dashed' as const : 'solid' as const,
    roundness: c4 ? null : { type: 3, value: 8 },
  };
}

function textPart(model: DrawingModel, area: Area, role: string, subjectId: string, source: string, box: Box, fontSize: number, y: number, { align = 'left' } = {}): SizedElement {
  const width = box.width - 48, text = wrapPresentationText(model, source, width, fontSize);
  return {
    id: areaElementId(model, area.id, role), seed: stableSeed(areaElementId(model, area.id, role)),
    part: mapping(model, subjectId, role.startsWith('note:') ? 'area-note' : `area-${role}`),
    groupIds: [areaGroupId(model, area.id)], type: 'text',
    x: box.x + 24, y, width, height: lineHeight(text, fontSize), text, originalText: source,
    fontSize, fontFamily: 2, lineHeight: 1.25, textAlign: align, verticalAlign: 'top',
    strokeColor: isModernProfile(model.presentationProfile) ? '#315B4F' : '#4F5D75', backgroundColor: 'transparent', fillStyle: 'solid',
    strokeWidth: 1, strokeStyle: 'solid', roughness: 0, opacity: 100,
  };
}

/** Area notes and subtitles share the same measured presentation geometry. */
export function areaGeometries(model: DrawingModel, nodeBoxes: Map<string, Box>,
  pageNoteBoxes: ReadonlyMap<string, Box> = new Map(), finalAreas?: ReadonlyMap<string, AreaBox>): Map<string, PresentedArea> {
  if (!isDiagramPresentationProfile(model.presentationProfile)) return sharedAreaGeometries((model.layout?.areas ?? []).map(area => ({
    id: area.id, title: area.title, nodeIds: area.nodeIds, parentId: area.parentId,
    typography: { fontSize: 24, lineHeight: 1.25 },
  })), nodeBoxes);
  const areas = model.layout?.areas ?? [], result = new Map<string, PresentedArea>(), autoGeometry = finalAreas ?? canonicalAutoAreaGeometries(model);
  const visit = (area: Area): PresentedArea | null => {
    if (result.has(area.id)) return result.get(area.id)!;
    const children = areas.filter(child => child.parentId === area.id).map(visit).filter(value => value != null);
    const attachedNotes = (model.page?.notes ?? []).filter(note => note.area === area.id);
    const attached = attachedNotes.filter(note => model.layout?.mode !== 'auto' || note.below)
      .map(note => pageNoteBoxes.get(note.id)).filter(value => value != null);
    const members = [...area.nodeIds.map(id => nodeBoxes.get(id)).filter(value => value != null), ...children, ...attached];
    if (!members.length) return null;
    const minX = Math.min(...members.map(box => box.x)), maxX = Math.max(...members.map(box => box.x + box.width));
    const minY = Math.min(...members.map(box => box.y)), maxY = Math.max(...members.map(box => box.y + box.height));
    const width = autoGeometry.get(area.id)?.width ?? Math.max(208, maxX - minX + 48), textWidth = width - 48;
    const title = wrapPresentationText(model, area.title, textWidth, 18);
    const subtitle = area.subtitle ? wrapPresentationText(model, area.subtitle, textWidth, 13) : null;
    const notes = (area.notes ?? []).map(note => ({ ...note, visible: wrapPresentationText(model, note.text, textWidth, 13) }));
    const pageNotes = attachedNotes.filter(note => model.layout?.mode === 'auto' && !note.below)
      .map(note => ({ ...note, visible: wrapPresentationText(model, note.text, textWidth, 14) }));
    const headerHeight = lineHeight(title, 18) + (subtitle ? 6 + lineHeight(subtitle, 13) : 0)
      + notes.reduce((sum, note) => sum + 6 + lineHeight(note.visible, 13), 0)
      + pageNotes.reduce((sum, note) => sum + 6 + lineHeight(note.visible, 14), 0);
    const box = {
      id: area.id, x: finalAreas?.get(area.id)?.x ?? minX - 24, y: finalAreas?.get(area.id)?.y ?? minY - headerHeight - 40,
      width, height: autoGeometry.get(area.id)?.height ?? maxY + 24 - (minY - headerHeight - 40),
      title, subtitle, notes, pageNotes, headerHeight,
    };
    result.set(area.id, box);
    return box;
  };
  for (const area of areas) visit(area);
  return result;
}

export function createAreaSkeleton(model: DrawingModel, nodeBoxes: Map<string, Box>,
  pageNoteBoxes: ReadonlyMap<string, Box> = new Map(), finalAreas?: ReadonlyMap<string, AreaBox>) {
  const boxes = areaGeometries(model, nodeBoxes, pageNoteBoxes, finalAreas);
  if (!isDiagramPresentationProfile(model.presentationProfile)) {
    const elements: SizedElement[] = [...(model.layout?.areas ?? [])]
      .sort((a, b) => boxes.get(b.id)!.width * boxes.get(b.id)!.height - boxes.get(a.id)!.width * boxes.get(a.id)!.height)
      .flatMap(area => {
        const { text, headerHeight, ...areaBox } = boxes.get(area.id)!;
        const base = (role: string) => ({ id: areaElementId(model, area.id, role), seed: stableSeed(areaElementId(model, area.id, role)),
          groupIds: [areaGroupId(model, area.id)], strokeColor: '#64748B', backgroundColor: 'transparent',
          fillStyle: 'solid', roughness: 0, opacity: 100, strokeWidth: 1, strokeStyle: 'solid' as const });
        return [{ ...base('shape'), type: 'rectangle', ...areaBox, roundness: null },
          { ...base('title'), type: 'text', x: areaBox.x + 24, y: areaBox.y + 14, text, originalText: area.title,
            width: areaBox.width - 48, height: headerHeight - 28, fontSize: 24, fontFamily: 2, lineHeight: 1.25,
            textAlign: 'left', verticalAlign: 'top' }];
      });
    return { boxes, elements };
  }
  const elements: SizedElement[] = [...(model.layout?.areas ?? [])]
    .sort((a, b) => boxes.get(b.id)!.width * boxes.get(b.id)!.height - boxes.get(a.id)!.width * boxes.get(a.id)!.height)
    .flatMap(area => {
      const box = boxes.get(area.id)!, groupIds = [areaGroupId(model, area.id)], style = areaStyle(model, area);
      const shapeId = areaElementId(model, area.id, 'shape');
      const shape = { id: shapeId, seed: stableSeed(shapeId), part: mapping(model, `area:${area.id}`, 'area-shape'),
        groupIds, type: 'rectangle', x: box.x, y: box.y, width: box.width, height: box.height, ...style };
      const align = model.presentationProfile === C4_REFERENCE_PROFILE ? 'center' : 'left';
      let y = box.y + 14;
      const title = textPart(model, area, 'title', `area:${area.id}:title`, area.title, box, 18, y, { align });
      y += title.height;
      const parts: SizedElement[] = [shape, title];
      if (area.subtitle) {
        y += 6;
        const subtitle = textPart(model, area, 'subtitle', `area:${area.id}:subtitle`, area.subtitle, box, 13, y, { align });
        parts.push(subtitle); y += subtitle.height;
      }
      for (const note of area.notes ?? []) {
        y += 6;
        const part = textPart(model, area, `note:${encodeURIComponent(note.id)}`, `area:${area.id}:note:${note.id}`, note.text, box, 13, y);
        parts.push(part); y += part.height;
      }
      return parts;
    });
  return { boxes, elements };
}

export function areaSceneParts(model: DrawingModel) {
  const result = new Map<string, ProtectedPart & { area: Area }>();
  if (!isDiagramPresentationProfile(model.presentationProfile)) {
    for (const area of model.layout?.areas ?? []) {
      result.set(areaElementId(model, area.id, 'shape'), { area, role: 'area-shape', type: 'rectangle', groupId: areaGroupId(model, area.id), mapped: false });
      result.set(areaElementId(model, area.id, 'title'), { area, role: 'area-title', type: 'text', text: area.title, groupId: areaGroupId(model, area.id), mapped: false });
    }
    return result;
  }
  for (const area of model.layout?.areas ?? []) {
    result.set(areaElementId(model, area.id, 'shape'), { area, subjectId: `area:${area.id}`, role: 'area-shape', type: 'rectangle', groupId: areaGroupId(model, area.id), mapped: true });
    result.set(areaElementId(model, area.id, 'title'), { area, subjectId: `area:${area.id}:title`, role: 'area-title', type: 'text', text: area.title, fontSize: 18, fontFamily: 2, lineHeight: 1.25, groupId: areaGroupId(model, area.id), mapped: true });
    if (area.subtitle) result.set(areaElementId(model, area.id, 'subtitle'), { area, subjectId: `area:${area.id}:subtitle`, role: 'area-subtitle', type: 'text', text: area.subtitle, fontSize: 13, fontFamily: 2, lineHeight: 1.25, groupId: areaGroupId(model, area.id), mapped: true });
    for (const note of area.notes ?? []) result.set(areaElementId(model, area.id, `note:${encodeURIComponent(note.id)}`), {
      area, subjectId: `area:${area.id}:note:${note.id}`, role: 'area-note', type: 'text', text: note.text, fontSize: 13, fontFamily: 2, lineHeight: 1.25, groupId: areaGroupId(model, area.id), mapped: true,
    });
    for (const note of model.page?.notes ?? []) if (note.area === area.id) result.set(pageNoteElementId(model, note.id), {
      area, subjectId: `note:${note.id}`, role: 'note', type: 'text', text: note.text, fontSize: 14, fontFamily: 2, lineHeight: 1.25, groupId: areaGroupId(model, area.id), mapped: true,
    });
  }
  return result;
}

export function inspectProtectedGroupGeometry(model: DrawingModel, parts: ReadonlyMap<string, ProtectedPart>,
  elements: readonly SceneElementView[], report: ElementReporter, { ignorePersistedGeometry = false } = {}) {
  const byId = new Map(elements.map(element => [element.id, element])), groups = new Map<string, [string, ProtectedPart][]>();
  for (const [id, part] of parts) if (part.mapped) {
    if (!groups.has(part.groupId)) groups.set(part.groupId, []);
    groups.get(part.groupId)!.push([id, part]);
  }
  const near = (left: number | undefined, right: number | undefined) => Number.isFinite(left) && Number.isFinite(right) && Math.abs(left! - right!) <= 0.25;
  const persisted = !ignorePersistedGeometry ? model.persistedGroups : null;
  if (persisted) {
    const ids = [...parts].filter(([, part]) => part.mapped).map(([id]) => id).sort();
    const catalogIds = Object.keys(persisted).sort();
    if (ids.length !== catalogIds.length || ids.some((id, index) => id !== catalogIds[index])) {
      report('PAGE_GEOMETRY_CATALOG_CHANGED', null, 'Persisted protected geometry must name every expected page and area part exactly once.');
    }
  }
  for (const [groupId, entries] of groups) {
    const anchorEntry = entries.find(([, part]) => part.role === 'area-shape') ?? entries.find(([, part]) => part.role === 'title');
    const anchor = byId.get(anchorEntry?.[0]!);
    if (!anchor || anchor.isDeleted) continue;
    for (const [id] of entries) {
      const element = byId.get(id), geometry = element?.groupGeometry;
      const exact = geometry && typeof geometry === 'object' && !Array.isArray(geometry)
        && Object.keys(geometry).sort().join(',') === 'dx,dy,height,width'
        && (['dx', 'dy', 'width', 'height'] as const).every(key => Number.isFinite(geometry[key]));
      const expected = persisted?.[id], expectedExact = expected && typeof expected === 'object' && !Array.isArray(expected)
        && Object.keys(expected).sort().join(',') === 'dx,dy,height,width'
        && (['dx', 'dy', 'width', 'height'] as const).every(key => Number.isFinite(expected[key]));
      if (!element || element.isDeleted) continue;
      // The persisted catalog is only a cache consistency check. Canonical
      // role geometry is enforced independently by page/area inspectors.
      const reference = geometry;
      if (!exact || persisted && (!expectedExact || (['dx', 'dy', 'width', 'height'] as const).some(key => !near(geometry[key], expected[key])))
        || !reference || !near(element.x, anchor.x + reference.dx) || !near(element.y, anchor.y + reference.dy)
        || !near(element.width!, reference.width) || !near(element.height!, reference.height)) {
        report('PAGE_PART_POSITION_CHANGED', element, `Protected group ${groupId} may move only as one translated group with unchanged part sizes.`);
      }
    }
  }
}

function inspectCanonicalAreaCopy(model: DrawingModel, area: Area, byId: ReadonlyMap<string, SceneElementView>, report: ElementReporter) {
  const shape = byId.get(areaElementId(model, area.id, 'shape'));
  if (!shape || shape.isDeleted) return;
  const autoGeometry = canonicalAutoAreaGeometries(model).get(area.id);
  const legacy = autoGeometry && Math.abs(shape.width!-autoGeometry.width)<=0.25 && Math.abs(shape.height!-autoGeometry.height)<=0.25;
  if (autoGeometry && !legacy) {
    const members = [...area.nodeIds.map(id=>byId.get(semanticElementId('node',id,'shape'))),
      ...(model.layout?.areas??[]).filter(child=>child.parentId===area.id).map(child=>byId.get(areaElementId(model,child.id,'shape'))),
      ...(model.page?.notes??[]).filter(note=>note.area===area.id&&note.below).map(note=>byId.get(pageNoteElementId(model,note.id)))].filter(value => value != null);
    const band = measureAreaHeader(model,area.id,shape.width!);
    const minWidth = Math.max(208,...members.map(member=>member.width!+48));
    const minHeight = band+24+Math.max(0,...members.map(member=>member.height!));
    if (shape.width!<minWidth-0.25 || shape.height!<minHeight-0.25) report('PAGE_PART_POSITION_CHANGED',shape,
      `Protected automatic area ${area.id} must fit its canonical header and declared content.`);
  }
  const width = shape.width!;
  let y = shape.y + 14;
  const specs = [{ id: areaElementId(model, area.id, 'title'), text: area.title, fontSize: 18 },
    ...(area.subtitle ? [{ id: areaElementId(model, area.id, 'subtitle'), text: area.subtitle, fontSize: 13 }] : []),
    ...(area.notes ?? []).map(note => ({ id: areaElementId(model, area.id, `note:${encodeURIComponent(note.id)}`), text: note.text, fontSize: 13 })),
    ...(model.layout?.mode === 'auto' ? (model.page?.notes ?? []).filter(note => note.area === area.id && !note.below)
      .map(note => ({ id: pageNoteElementId(model, note.id), text: note.text, fontSize: 14 })) : [])];
  for (const [index, spec] of specs.entries()) {
    if (index) y += 6;
    const element = byId.get(spec.id);
    const height = lineHeight(wrapPresentationText(model, spec.text, width - 48, spec.fontSize), spec.fontSize);
    if (element && !element.isDeleted && (Math.abs(element.x - shape.x - 24) > 0.25 || Math.abs(element.y - y) > 0.25
      || Math.abs(element.width! - (width - 48)) > 0.25 || Math.abs(element.height! - height) > 0.25)) {
      report('PAGE_PART_POSITION_CHANGED', element, `Protected area ${area.id} copy must retain its shape-relative geometry.`);
    }
    y += height;
  }
}

/** Area identity, copy, style and group are protected; placement remains editable. */
export function inspectAreaScene(model: DrawingModel, elements: readonly SceneElementView[], report: ElementReporter) {
  const expected = areaSceneParts(model), byId = new Map(elements.map(element => [element.id, element]));
  const diagramProfile = isDiagramPresentationProfile(model.presentationProfile);
  const groups = new Map((model.layout?.areas ?? []).map(area => [areaGroupId(model, area.id), area.id]));
  for (const element of elements) {
    if (element.isDeleted) continue;
    const part = expected.get(element.id);
    if (element.id?.startsWith('lm:area:') && !part) report('UNKNOWN_AREA_PART', element, 'The area part is not declared by this view.');
    for (const group of element.groupIds ?? []) if (groups.has(group) && part?.area.id !== groups.get(group)) {
      report('AREA_GROUP_CHANGED', element, 'An area group may contain only its declared boundary and protected copy.');
    }
  }
  for (const [id, part] of expected) {
    const element = byId.get(id);
    if (!element || element.isDeleted) { report('MISSING_AREA_PART', element, `Area ${part.area.id} needs its ${part.role}.`); continue; }
    const correctGroup = Array.isArray(element.groupIds) && (diagramProfile
      ? element.groupIds.length === 1 && element.groupIds[0] === part.groupId : element.groupIds.includes(part.groupId));
    if (element.type !== part.type || !correctGroup || !diagramProfile && element.part
      || element.containerId || element.startBinding || element.endBinding || element.boundElements?.length) {
      report('AREA_PART_CHANGED', element, 'Area parts must keep their type, sole canonical group, and remain unbound.');
    }
    if (!(['x', 'y', 'width', 'height', 'angle'] as const).every(key => Number.isFinite(element[key])) || element.width! <= 0 || element.height! <= 0
      || diagramProfile && element.angle !== 0) {
      report('INVALID_AREA_GEOMETRY', element, 'Area geometry must remain finite, unrotated and nonempty.');
    }
    if (part.text !== undefined && (element.originalText !== part.text || !matchesNativeText(element.text, part.text))) {
      report(part.role === 'area-title' ? 'AREA_TITLE_CHANGED' : 'AREA_TEXT_CHANGED', element, 'Area copy must match the declared source.');
    }
    if (diagramProfile && part.type === 'text' && (element.fontSize !== part.fontSize || !matchesPresentationFont(element.fontFamily, part.fontFamily) || element.lineHeight !== part.lineHeight)) {
      report('PAGE_TEXT_STYLE_CHANGED', element, 'Protected area text must retain its canonical role size, font, and line height.');
    }
    if (diagramProfile && part.role === 'area-shape') {
      const expectedStyle = areaStyle(model, part.area);
      if (element.strokeStyle !== expectedStyle.strokeStyle || element.strokeColor !== expectedStyle.strokeColor
        || element.backgroundColor !== expectedStyle.backgroundColor || element.opacity !== 100
        || (expectedStyle.roundness?.type ?? null) !== (element.roundness?.type ?? null)) {
        report('AREA_STYLE_CHANGED', element, 'The area boundary must retain its declared profile style.');
      }
    }
  }
  if (diagramProfile) for (const area of model.layout?.areas ?? []) inspectCanonicalAreaCopy(model, area, byId, report);
  return expected;
}

/** Painted geometry determines membership warnings; bindings are never trusted. */
export function inspectAreaLayout(model: DrawingModel, elements: readonly SceneElementView[], { checkNoteBoundaries = false } = {}) {
  const budget = createWorkBudget('inspection');
  try { return inspectAreaLayoutWithinBudget(model, elements, budget, checkNoteBoundaries); }
  catch(error) { if (!(error instanceof LayoutResourceError) && !(error instanceof RouteGeometryError)) throw error; return error.diagnostics; }
}
function inspectAreaLayoutWithinBudget(model: DrawingModel, elements: readonly SceneElementView[], budget: WorkBudget, checkNoteBoundaries: boolean) {
  const routes = new Map<string, MeasuredRoute>();
  for (const arrow of elements) if (!arrow.isDeleted && arrow.part?.kind === 'edge' && arrow.part.role === 'arrow') routes.set(arrow.id, measureRoute(arrow,{budget,path:'/inspection/areas/routes'}));
  const byId = new Map(elements.map(element => [element.id, element])), warnings = [];
  const areas = model.layout?.areas ?? [], diagramProfile = isDiagramPresentationProfile(model.presentationProfile);
  // Build-only: interactive inspection and saved-document admission keep their existing contract.
  const notes = [];
  const textOptions = { typography: model.presentationProfile === EDITORIAL_V5_PROFILE };
  if (checkNoteBoundaries) for (const element of elements) {
    if (element.isDeleted || element.part?.kind !== 'page' || !['note', 'area-note'].includes(element.part.role)) continue;
    budget.text(element.text ?? '', '/inspection/areas/notes');
    const lines = paintedTextLines(element, budget, textOptions);
    if (lines) notes.push({ element, lines });
  }
  const nodeBoxes = new Map<string, Box>();
  if (diagramProfile) for (const node of model.nodes) {
    const shape = byId.get(semanticElementId('node', node.id, 'shape'));
    if (shape && !shape.isDeleted && Number.isFinite(shape.width) && Number.isFinite(shape.height)) {
      nodeBoxes.set(node.id, { x: shape.x, y: shape.y, width: shape.width!, height: shape.height! });
    }
  }
  const sideForPoint = (box: Box, point: readonly number[]) => {
    const distances = [
      ['left', Math.abs(point[0] - box.x)],
      ['right', Math.abs(point[0] - (box.x + box.width))],
      ['top', Math.abs(point[1] - box.y)],
      ['bottom', Math.abs(point[1] - (box.y + box.height))],
    ] as const;
    return distances.reduce((best, item) => item[1] < best[1] ? item : best)[0];
  };
  const unobstructedFacing = (fromId: string, toId: string, source: Box, target: Box) => {
    const overlapY = Math.min(source.y + source.height, target.y + target.height) - Math.max(source.y, target.y);
    const overlapX = Math.min(source.x + source.width, target.x + target.width) - Math.max(source.x, target.x);
    const dx = Math.max(0, target.x - (source.x + source.width), source.x - (target.x + target.width));
    const dy = Math.max(0, target.y - (source.y + source.height), source.y - (target.y + target.height));
    if (overlapY > 0 && dx > 0 && dy === 0) {
      const left = Math.min(source.x + source.width, target.x + target.width);
      const right = Math.max(source.x, target.x);
      const top = Math.max(source.y, target.y);
      const bottom = Math.min(source.y + source.height, target.y + target.height);
      for (const [id, box] of nodeBoxes) {
        budget.charge('comparisons', 1, '/inspection/areas/routes');
        if (id === fromId || id === toId) continue;
        if (box.x < right - 1 && box.x + box.width > left + 1 && box.y < bottom - 1 && box.y + box.height > top + 1) return null;
      }
      return {
        axis: 'horizontal' as const, gap: dx, left, right, top, bottom,
        facingFrom: source.x + source.width <= target.x ? 'right' as const : 'left' as const,
        facingTo: source.x + source.width <= target.x ? 'left' as const : 'right' as const,
      };
    }
    if (overlapX > 0 && dy > 0 && dx === 0) {
      const top = Math.min(source.y + source.height, target.y + target.height);
      const bottom = Math.max(source.y, target.y);
      const left = Math.max(source.x, target.x);
      const right = Math.min(source.x + source.width, target.x + target.width);
      for (const [id, box] of nodeBoxes) {
        budget.charge('comparisons', 1, '/inspection/areas/routes');
        if (id === fromId || id === toId) continue;
        if (box.x < right - 1 && box.x + box.width > left + 1 && box.y < bottom - 1 && box.y + box.height > top + 1) return null;
      }
      return {
        axis: 'vertical' as const, gap: dy, left, right, top, bottom,
        facingFrom: source.y + source.height <= target.y ? 'bottom' as const : 'top' as const,
        facingTo: source.y + source.height <= target.y ? 'top' as const : 'bottom' as const,
      };
    }
    return null;
  };
  if (diagramProfile) for (const edge of model.edges) {
    const arrow = byId.get(semanticElementId('edge', edge.id, 'arrow'));
    if (!arrow || arrow.isDeleted || !Array.isArray(arrow.points) || arrow.points.length < 2) continue;
    const route = absoluteRoutePoints(arrow as SceneElementView & { points: number[][] });
    const length = routes.get(arrow.id)!.length;
    const portDirect = Math.abs(route[0][0] - route.at(-1)![0]) + Math.abs(route[0][1] - route.at(-1)![1]);
    const sourceBox = nodeBoxes.get(edge.from), targetBox = nodeBoxes.get(edge.to);
    const cardDx = sourceBox && targetBox && edge.from !== edge.to
      ? Math.max(0, targetBox.x - (sourceBox.x + sourceBox.width), sourceBox.x - (targetBox.x + targetBox.width)) : 0;
    const cardDy = sourceBox && targetBox && edge.from !== edge.to
      ? Math.max(0, targetBox.y - (sourceBox.y + sourceBox.height), sourceBox.y - (targetBox.y + targetBox.height)) : 0;
    const cardDirect = cardDx + cardDy;
    const direct = cardDirect > 0 ? cardDirect : portDirect;
    if (direct > 0 && length / direct > ROUTE_DETOUR_WARN_RATIO) warnings.push({
      code: 'EDGE_ROUTE_DETOUR', severity: 'warning', path: `/edges/${edge.id}`, ids: [edge.id],
      value: Number((length / direct).toFixed(4)), limit: ROUTE_DETOUR_WARN_RATIO,
      message: `Relation ${edge.id} is more than ${ROUTE_DETOUR_WARN_RATIO}× its direct orthogonal distance.`,
    });
    if (!sourceBox || !targetBox || edge.from === edge.to) continue;
    const adjacent = unobstructedFacing(edge.from, edge.to, sourceBox, targetBox);
    if (!adjacent) continue;
    const declaredPorts = model.layout?.presentation?.relations?.[edge.id]?.ports;
    const hasWaypoints = Boolean(model.layout?.routes?.[edge.id]?.waypoints?.length);
    const requestsNonFacingPort = Boolean(
      (declaredPorts?.from && declaredPorts.from.side !== adjacent.facingFrom)
      || (declaredPorts?.to && declaredPorts.to.side !== adjacent.facingTo),
    );
    const hasExplicitRoute = hasWaypoints || requestsNonFacingPort;
    const actualFrom = sideForPoint(sourceBox, route[0]), actualTo = sideForPoint(targetBox, route.at(-1)!);
    const abandonedFacing = actualFrom !== adjacent.facingFrom || actualTo !== adjacent.facingTo;
    const ratio = adjacent.gap > 0 ? length / adjacent.gap : 0;
    if (!hasExplicitRoute && (abandonedFacing || ratio > ADJACENT_DETOUR_WARN_RATIO)) {
      warnings.push({
        code: 'ADJACENT_EDGE_DETOUR', severity: 'warning', path: `/edges/${edge.id}`, ids: [edge.id],
        value: Number(ratio.toFixed(4)), limit: ADJACENT_DETOUR_WARN_RATIO,
        message: abandonedFacing
          ? `Adjacent relation ${edge.id} abandoned its facing ${adjacent.facingFrom}/${adjacent.facingTo} sides (${actualFrom}/${actualTo}, ${ratio.toFixed(2)}× the ${Math.round(adjacent.gap)}px card gap).`
          : `Adjacent relation ${edge.id} detours ${ratio.toFixed(2)}× the ${Math.round(adjacent.gap)}px card gap (limit ${ADJACENT_DETOUR_WARN_RATIO}×).`,
      });
    }
    if (adjacent.axis === 'horizontal') {
      const labelEl = byId.get(semanticElementId('edge', edge.id, 'label'));
      if (!labelEl || labelEl.isDeleted || !Number.isFinite(labelEl.width) || !Number.isFinite(labelEl.height)) continue;
      const transitIds: string[] = [];
      const crossings: number[] = [];
      const arrowY = route.every(point => Math.abs(point[1] - route[0][1]) < 2)
        ? route[0][1] : (adjacent.top + adjacent.bottom) / 2;
      for (const other of model.edges) {
        if (other.id === edge.id) continue;
        const sharesEndpoint = other.from === edge.from || other.from === edge.to
          || other.to === edge.from || other.to === edge.to;
        const otherArrow = byId.get(semanticElementId('edge', other.id, 'arrow'));
        if (!otherArrow || otherArrow.isDeleted) continue;
        const otherRoute = routes.get(otherArrow.id);
        if (!otherRoute) continue;
        let crosses = false;
        for (const [a, b] of routeSegments(otherRoute)) {
          budget.charge('comparisons', 1, '/inspection/areas/routes');
          const segTop = Math.min(a[1], b[1]), segBottom = Math.max(a[1], b[1]);
          if (sharesEndpoint) {
            if (!(segTop < arrowY - 1 && segBottom > arrowY + 1)) continue;
          } else if (segBottom < adjacent.top + 1 || segTop > adjacent.bottom - 1) continue;
          const dy = b[1] - a[1];
          const crossX = Math.abs(dy) > 1e-6
            ? a[0] + (b[0] - a[0]) * Math.max(0, Math.min(1, (arrowY - a[1]) / dy))
            : (a[0] + b[0]) / 2;
          if (crossX > adjacent.left + 1 && crossX < adjacent.right - 1) {
            crosses = true;
            crossings.push(crossX);
          }
        }
        if (crosses) transitIds.push(other.id);
      }
      if (!transitIds.length) continue;
      crossings.sort((left, right) => left - right);
      const uniqueXs: number[] = [];
      for (const x of crossings) if (!uniqueXs.length || x - uniqueXs.at(-1)! > 1) uniqueXs.push(x);
      const cuts = [adjacent.left, ...uniqueXs, adjacent.right];
      let maxSubSpan = 0;
      for (let index = 0; index < cuts.length - 1; index += 1) {
        maxSubSpan = Math.max(maxSubSpan, cuts[index + 1] - cuts[index]);
      }
      const labelOutsideCorridor = labelEl.x < adjacent.left - 2
        || labelEl.x + labelEl.width! > adjacent.right + 2
        || labelEl.y + labelEl.height! < adjacent.top - 2
        || labelEl.y > adjacent.bottom + 2;
      const labelSqueezed = labelEl.width! + 16 > maxSubSpan;
      const crampedSubSpan = maxSubSpan < TIGHT_CORRIDOR_MIN_SUBSPAN;
      if (labelOutsideCorridor || labelSqueezed || crampedSubSpan) {
        warnings.push({
          code: 'TIGHT_CORRIDOR', severity: 'warning', path: `/edges/${edge.id}`,
          ids: [edge.id, ...transitIds],
          value: {
            gap: Math.round(adjacent.gap),
            maxSubSpan: Math.round(maxSubSpan),
            transitEdges: transitIds.length,
            labelWidth: Math.round(labelEl.width!),
          },
          limit: { minSubSpan: Math.max(TIGHT_CORRIDOR_MIN_SUBSPAN, Math.round(labelEl.width! + 16)) },
          message: `Tight corridor between ${edge.from} and ${edge.to} (${Math.round(adjacent.gap)}px gap, ${transitIds.length} transit relation(s): ${transitIds.join(', ')}; max free sub-span ${Math.round(maxSubSpan)}px for label ${edge.id} (${Math.round(labelEl.width!)}px)). Increase horizontal gap or reorder crossing cards.`,
        });
      }
    }
  }
  const descendantNodes = (areaId: string) => {
    const owned = new Set(areas.find(area => area.id === areaId)?.nodeIds ?? []), pending = areas.filter(area => area.parentId === areaId);
    for (let index = 0; index < pending.length; index += 1) {
      for (const nodeId of pending[index].nodeIds) owned.add(nodeId);
      pending.push(...areas.filter(area => area.parentId === pending[index].id));
    }
    return owned;
  };
  for (const area of areas) {
    const shape = byId.get(areaElementId(model, area.id, 'shape'));
    if (!shape || shape.isDeleted) continue;
    const members = [...area.nodeIds.map(id => byId.get(semanticElementId('node', id, 'shape'))),
      ...(areas.filter(child => child.parentId === area.id)).map(child => byId.get(areaElementId(model, child.id, 'shape'))),
      ...(model.page?.notes ?? []).filter(note => note.area === area.id).map(note => byId.get(pageNoteElementId(model, note.id))),
      ...(!isDiagramPresentationProfile(model.presentationProfile) ? [byId.get(areaElementId(model, area.id, 'title'))] : [])];
    if (shape.angle || members.some(member => member && (member.angle || !inside(shape, member)))) warnings.push({
      code: 'AREA_MEMBER_OUTSIDE', path: `/layout/areas/${area.id}`, ids: [area.id],
      message: `Area “${area.title}”: declared content is outside the painted boundary. Model membership is unchanged.`,
    });
    const owned = descendantNodes(area.id);
    for (const node of model.nodes) {
      const candidate = byId.get(semanticElementId('node', node.id, 'shape'));
      if (!owned.has(node.id) && candidate && inside(shape, candidate)) warnings.push({
        code: 'AREA_NONMEMBER_INSIDE', path: `/layout/areas/${area.id}`, ids: [area.id, node.id],
        message: `Area “${area.title}” visually encloses nonmember ${node.id}; membership remains declared, not inferred.`,
      });
    }
    const left = shape.x, top = shape.y;
    const right = shape.x + shape.width!, bottom = shape.y + shape.height!;
    const boundary: [Point, Point][] = [
      [[left, top], [right, top]], [[right, top], [right, bottom]],
      [[right, bottom], [left, bottom]], [[left, bottom], [left, top]],
    ];
    for (const { element, lines } of notes) {
      const crosses = lines.some(box => {
        budget.charge('comparisons', 4, '/inspection/areas/notes');
        const target = { left: box.x, top: box.y, right: box.x + box.width, bottom: box.y + box.height };
        return box.width > 0 && boundary.some(segment => segmentEntersBox(segment, target));
      });
      if (crosses) warnings.push({
        code: 'AREA_NOTE_BOUNDARY', path: `/layout/areas/${area.id}`, ids: [area.id, element.id],
        message: `Note ${element.part!.subjectId} (${element.id}) crosses the boundary of area ${area.id} (“${area.title}”); declare the note's area membership or place it entirely outside the contour.`,
      });
    }
    if (!diagramProfile) continue;
    for (const edge of model.edges) {
      const arrow = byId.get(semanticElementId('edge', edge.id, 'arrow'));
      if (!arrow || arrow.isDeleted || !Array.isArray(arrow.points) || arrow.points.length < 2) continue;
      const route = absoluteRoutePoints(arrow as SceneElementView & { points: number[][] });
      const extent = routes.get(arrow.id)!.bounds;
      if (owned.has(edge.from) && owned.has(edge.to)
        && (extent.left < left - 1 || extent.right > right + 1 || extent.top < top - 1 || extent.bottom > bottom + 1)) warnings.push({
        code: 'AREA_ROUTE_OUTSIDE', path: `/layout/areas/${area.id}`, ids: [area.id, edge.id],
        message: `Relation ${edge.id} connects two members of area ${area.id} but leaves its painted boundary.`,
      });
    }
    for (const element of elements) {
      const role = element.part?.role;
      if (element.isDeleted || !['label', 'label-mask'].includes(role!)) continue;
      const target = { left: element.x - 4, top: element.y - 4, right: element.x + element.width! + 4, bottom: element.y + element.height! + 4 };
      if (boundary.some(segment => segmentEntersBox(segment, target))) warnings.push({
        code: 'AREA_LABEL_BOUNDARY', path: `/layout/areas/${area.id}`, ids: [area.id, element.id],
        message: `Relation ${role} ${element.id} is within four scene units of area ${area.id}'s boundary stroke.`,
      });
    }
  }
  return warnings;
}
