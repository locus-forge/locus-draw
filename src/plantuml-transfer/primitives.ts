import { DrawSourceError } from '../source/errors.js';
import type { SvgNode } from './svg-document.js';
import {
  IDENTITY, apply, boundsOf, isAxisAligned, multiply, parsePathData, parseTransform,
  type Box, type Matrix, type Point,
} from './geometry.js';

/**
 * The SVG group that owns a primitive. PlantUML names graph objects with
 * `data-qualified-name`, sequence participants with `data-entity-uid` and
 * links with `data-entity-1`/`data-entity-2`; Graphviz (`@startdot`) names
 * `node`, `cluster` and `edge` groups with a `<title>` child.
 */
export interface Owner {
  /** Unique within the page; parts of one sequence participant share it. */
  readonly key: string;
  /** The SVG class of the group, for example `entity`, `participant`, `link`, `node`, `edge`, `title`. */
  readonly kind: string;
  /** Stable author address. Absent for anonymous groups such as a title or legend. */
  readonly name?: string;
  /** Raw end references of a link, resolved against `PrimitiveSet.references`. */
  readonly ends?: readonly [string, string];
}

export interface Paint {
  stroke: string;
  strokeWidth: number;
  strokeStyle: 'solid' | 'dashed' | 'dotted';
  fill: string;
  opacity: number;
}

interface Base { order: number; owner?: Owner; part?: string; paint: Paint; locator: string }
export type Primitive = Base & (
  | { kind: 'rect'; box: Box; radius: number; svgRadii: Point }
  | { kind: 'ellipse'; box: Box }
  | { kind: 'outline'; points: Point[]; closed: boolean; source: string }
  | { kind: 'text'; x: number; y: number; text: string; fontSize: number; fontFamily: string;
      bold: boolean; italic: boolean; anchor: 'start' | 'middle' | 'end'; textLength?: number }
  | { kind: 'image'; box: Box; href: string; mimeType: string }
);

export type SimplificationKind = 'shadow' | 'gradient' | 'link' | 'bold' | 'italic';

export interface PrimitiveSet {
  diagramType: string;
  canvas: Box;
  background?: string;
  primitives: Primitive[];
  /** SVG ids, sequence uids and Graphviz node names → owner key. */
  references: Map<string, string>;
  simplifications: Map<SimplificationKind, { count: number; detail: string }>;
}

const DRAWN = new Set(['rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'path', 'text', 'image']);
const IGNORED = new Set(['title', 'desc', 'metadata']);
const GRAPHVIZ_GROUPS = new Set(['node', 'cluster', 'edge']);
const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml']);
const INHERITED = ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'fill-opacity', 'stroke-opacity',
  'font-family', 'font-size', 'font-weight', 'font-style', 'text-anchor'] as const;

function unsupported(path: string, message: string): DrawSourceError {
  return new DrawSourceError([{ code: 'TRANSFER_UNSUPPORTED', path, message, severity: 'error' }]);
}

function styleRules(node: SvgNode): Record<string, string> {
  const rules: Record<string, string> = {};
  for (const rule of (node.attributes.style ?? '').split(';')) {
    const colon = rule.indexOf(':');
    if (colon > 0) rules[rule.slice(0, colon).trim()] = rule.slice(colon + 1).trim();
  }
  return rules;
}

function numberOf(value: string | undefined, fallback = 0): number {
  if (value === undefined || value === '') return fallback;
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function withAlpha(color: string, alpha: number): string {
  if (alpha >= 0.999) return color;
  if (alpha <= 0.001) return 'transparent';
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color)?.[1];
  if (!hex) return color;
  const full = hex.length === 3 ? [...hex].map(char => char + char).join('') : hex;
  return `#${full}${Math.round(alpha * 255).toString(16).padStart(2, '0')}`;
}

interface Defs { gradients: Map<string, string>; filters: Set<string> }

function collectDefs(root: SvgNode): Defs {
  const defs: Defs = { gradients: new Map(), filters: new Set() };
  const visit = (node: SvgNode, inDefs: boolean): void => {
    for (const child of node.children) {
      if (child.name === 'defs') visit(child, true);
      else if (child.name === 'linearGradient' || child.name === 'radialGradient') {
        const stop = child.children.find(item => item.name === 'stop');
        const color = stop ? (stop.attributes['stop-color'] ?? styleRules(stop)['stop-color']) : undefined;
        if (child.attributes.id && color) defs.gradients.set(child.attributes.id, color);
      } else if (child.name === 'filter') {
        const shadow = child.children.some(item => item.name === 'feGaussianBlur' || item.name === 'feOffset');
        if (child.attributes.id && shadow) defs.filters.add(child.attributes.id);
      } else if (inDefs) {
        throw unsupported('/svg/defs', `Unsupported definition <${child.name}> in PlantUML SVG.`);
      } else visit(child, false);
    }
  };
  visit(root, false);
  return defs;
}

/**
 * Flatten one PlantUML (or Graphviz) SVG document into positioned primitives,
 * each tagged with its owning named group. Supported effects are recorded as
 * simplifications; anything else that would change the drawing is refused with
 * `TRANSFER_UNSUPPORTED` naming the construct.
 */
export function readPrimitives(root: SvgNode): PrimitiveSet {
  const viewBox = (root.attributes.viewBox ?? '').trim().split(/[\s,]+/).map(Number);
  const width = numberOf(root.attributes.width), height = numberOf(root.attributes.height);
  const canvas: Box = viewBox.length === 4 && viewBox.every(Number.isFinite)
    ? { x: viewBox[0]!, y: viewBox[1]!, width: viewBox[2]!, height: viewBox[3]! }
    : { x: 0, y: 0, width, height };
  if (!(canvas.width > 0 && canvas.height > 0)) throw unsupported('/svg', 'The SVG has no usable viewBox or size.');
  const defs = collectDefs(root);
  const graphviz = root.children.some(child => child.name === 'g' && child.attributes.class === 'graph');
  const result: PrimitiveSet = {
    diagramType: root.attributes['data-diagram-type'] ?? (graphviz ? 'GRAPHVIZ' : 'UNKNOWN'),
    canvas,
    background: styleRules(root).background ?? styleRules(root)['background-color'],
    primitives: [],
    references: new Map(),
    simplifications: new Map(),
  };
  const simplify = (kind: SimplificationKind, detail: string) => {
    const entry = result.simplifications.get(kind);
    if (entry) entry.count += 1;
    else result.simplifications.set(kind, { count: 1, detail });
  };
  let anonymous = 0;

  const ownerOf = (node: SvgNode, inherited: Owner | undefined): { owner?: Owner; part?: string } => {
    const a = node.attributes, cls = a.class ?? '';
    if (a['data-entity-1'] !== undefined && a['data-entity-2'] !== undefined) {
      const key = `link:${a.id ?? anonymous++}`;
      return { owner: { key, kind: cls.split(/\s+/)[0] || 'link', ends: [a['data-entity-1'], a['data-entity-2']] } };
    }
    if (a['data-qualified-name'] !== undefined) {
      const uid = a['data-entity-uid'];
      const key = uid ? `obj:${uid}` : `obj:${a.id ?? a['data-qualified-name']}`;
      if (a.id) result.references.set(a.id, key);
      if (uid) result.references.set(uid, key);
      const classes = cls.split(/\s+/).filter(Boolean);
      const kind = classes.includes('participant') || classes.some(item => item.startsWith('participant-')) ? 'participant' : classes[0] ?? 'entity';
      const part = classes.find(item => item.startsWith('participant-'))?.slice('participant-'.length);
      return { owner: { key, kind, name: a['data-qualified-name'] }, ...(part ? { part } : {}) };
    }
    if (graphviz && GRAPHVIZ_GROUPS.has(cls)) {
      const title = node.children.find(child => child.name === 'title')?.text.trim();
      if (!title) throw unsupported(`/svg/g[${a.id ?? cls}]`, `Graphviz ${cls} group without a <title> name.`);
      const key = `${cls}:${a.id ?? anonymous++}`;
      if (cls === 'edge') {
        const match = /^(.*?)(->|--)(.*)$/.exec(title);
        if (!match) throw unsupported(`/svg/g[${a.id ?? cls}]`, `Graphviz edge title ${JSON.stringify(title)} names no ends.`);
        // Ends may carry a port (`inspect:s`); the scene resolves the bare node name.
        return { owner: { key, kind: 'edge', ends: [match[1]!.trim(), match[3]!.trim()] } };
      }
      result.references.set(title, key);
      return { owner: { key, kind: cls, name: title } };
    }
    if (cls && cls !== 'graph' && !inherited) return { owner: { key: `${cls.split(/\s+/)[0]}:${anonymous++}`, kind: cls.split(/\s+/)[0]! } };
    return { owner: inherited };
  };

  /** Stroke widths and dashes scale with the uniform part of the element's transform, as SVG draws them. */
  const paintOf = (node: SvgNode, style: Record<string, string>, locator: string, text: boolean, matrix: Matrix): Paint => {
    const scale = Math.sqrt(Math.abs(matrix[0] * matrix[3] - matrix[1] * matrix[2]));
    const color = (value: string | undefined, fallback: string): string => {
      if (value === undefined || value === '') return fallback;
      if (value === 'none' || value === 'transparent') return 'transparent';
      const reference = /^url\(\s*#([^)]+)\)$/.exec(value);
      if (reference) {
        const gradient = defs.gradients.get(reference[1]!.trim());
        if (!gradient) throw unsupported(locator, `Paint ${value} refers to an unsupported definition.`);
        simplify('gradient', `Gradient ${reference[1]} became its first colour ${gradient}.`);
        return gradient;
      }
      return value;
    };
    const fill = withAlpha(color(style.fill, '#000000'), numberOf(style['fill-opacity'], 1));
    const stroke = withAlpha(color(text ? 'none' : style.stroke, 'transparent'), numberOf(style['stroke-opacity'], 1));
    const dash = (style['stroke-dasharray'] ?? 'none').split(/[\s,]+/).map(Number).filter(value => value > 0).map(value => value * scale);
    return {
      fill,
      stroke,
      strokeWidth: numberOf(style['stroke-width'], 1) * scale,
      strokeStyle: dash.length === 0 ? 'solid' : dash[0]! <= 3 ? 'dotted' : 'dashed',
      opacity: Math.round(Math.max(0, Math.min(1, numberOf(node.attributes.opacity ?? styleRules(node).opacity, 1))) * 100),
    };
  };

  const visit = (node: SvgNode, matrix: Matrix, inherited: Record<string, string>, owner: Owner | undefined, part: string | undefined, path: string): void => {
    for (const child of node.children) {
      const name = child.name;
      const locator = `${path}/${name}[${result.primitives.length}]`;
      if (name === 'defs' || IGNORED.has(name)) continue;
      const rules = styleRules(child);
      if (child.attributes.display === 'none' || rules.display === 'none' || child.attributes.visibility === 'hidden') continue;
      for (const key of ['clip-path', 'mask', 'marker-start', 'marker-mid', 'marker-end']) {
        if (child.attributes[key] ?? rules[key]) throw unsupported(locator, `Attribute ${key} is not supported in PlantUML SVG transfer.`);
      }
      const filter = child.attributes.filter ?? rules.filter;
      if (filter && filter !== 'none') {
        const id = /^url\(\s*#([^)]+)\)$/.exec(filter)?.[1]?.trim();
        if (!id || !defs.filters.has(id)) throw unsupported(locator, `Filter ${filter} is not a PlantUML shadow.`);
        simplify('shadow', 'The shadow filter was removed.');
      }
      let local = matrix;
      if (child.attributes.transform) {
        const parsed = parseTransform(child.attributes.transform);
        if (!parsed) throw unsupported(locator, `Transform ${JSON.stringify(child.attributes.transform)} is not understood.`);
        local = multiply(matrix, parsed);
      }
      const style: Record<string, string> = { ...inherited };
      for (const key of INHERITED) {
        const value = rules[key] ?? child.attributes[key];
        if (value !== undefined) style[key] = value;
      }
      if (name === 'g' || name === 'a') {
        if (name === 'a') {
          const href = child.attributes.href ?? child.attributes['xlink:href'] ?? '';
          simplify('link', `The hyperlink ${href} was dropped; its content stays.`);
        }
        const next = name === 'g' ? ownerOf(child, owner) : { owner, part };
        visit(child, local, style, next.owner, next.part ?? part, locator);
        continue;
      }
      if (!DRAWN.has(name)) throw unsupported(locator, `Unsupported SVG element <${name}> in PlantUML output.`);
      const base = { order: result.primitives.length, owner, ...(part ? { part } : {}), locator };
      const a = child.attributes;
      const outline = (points: Point[], closed: boolean) => result.primitives.push({
        ...base, kind: 'outline', points: points.map(point => apply(local, point)), closed,
        source: name, paint: paintOf(child, style, locator, false, local),
      });
      if (name === 'rect' || name === 'ellipse' || name === 'circle') {
        const rx = name === 'circle' ? numberOf(a.r) : numberOf(a.rx, numberOf(a.ry));
        const ry = name === 'circle' ? numberOf(a.r) : numberOf(a.ry, numberOf(a.rx));
        const local0: Box = name === 'rect'
          ? { x: numberOf(a.x), y: numberOf(a.y), width: numberOf(a.width), height: numberOf(a.height) }
          : { x: numberOf(a.cx) - rx, y: numberOf(a.cy) - ry, width: 2 * rx, height: 2 * ry };
        if (!(local0.width >= 0 && local0.height >= 0)) throw unsupported(locator, `Negative size in <${name}>.`);
        if (isAxisAligned(local)) {
          const [x, y] = apply(local, [local0.x, local0.y]);
          const box = { x, y, width: local0.width * local[0], height: local0.height * local[3] };
          const paint = paintOf(child, style, locator, false, local);
          if (name === 'rect') result.primitives.push({ ...base, kind: 'rect', box, radius: Math.min(rx, ry) * local[0],
            svgRadii: [rx * local[0], ry * local[3]], paint });
          else result.primitives.push({ ...base, kind: 'ellipse', box, paint });
        } else if (name === 'rect' && rx === 0) {
          outline([[local0.x, local0.y], [local0.x + local0.width, local0.y], [local0.x + local0.width, local0.y + local0.height],
            [local0.x, local0.y + local0.height], [local0.x, local0.y]], true);
        } else {
          throw unsupported(locator, `A rotated or skewed <${name}> cannot become an editable shape.`);
        }
      } else if (name === 'line') {
        outline([[numberOf(a.x1), numberOf(a.y1)], [numberOf(a.x2), numberOf(a.y2)]], false);
      } else if (name === 'polyline' || name === 'polygon') {
        const values = (a.points ?? '').trim().split(/[\s,]+/).filter(Boolean).map(Number);
        if (values.length < 4 || values.length % 2 || !values.every(Number.isFinite)) throw unsupported(locator, `Invalid points in <${name}>.`);
        const points: Point[] = [];
        for (let index = 0; index < values.length; index += 2) points.push([values[index]!, values[index + 1]!]);
        if (name === 'polygon' && (points[0]![0] !== points.at(-1)![0] || points[0]![1] !== points.at(-1)![1])) points.push(points[0]!);
        outline(points, name === 'polygon');
      } else if (name === 'path') {
        const subpaths = parsePathData(a.d ?? '');
        if (!subpaths) throw unsupported(locator, 'Path data is not valid SVG path syntax.');
        for (const subpath of subpaths) if (subpath.points.length >= 2) outline(subpath.points, subpath.closed);
      } else if (name === 'text') {
        if (child.children.length) throw unsupported(locator, `Text with nested <${child.children[0]!.name}> is not supported.`);
        if (!isAxisAligned(local) || Math.abs(local[0] - local[3]) > 1e-9) throw unsupported(locator, 'Rotated or stretched text cannot stay editable.');
        if (/[\s,]/.test((a.x ?? '').trim()) || /[\s,]/.test((a.y ?? '').trim())) throw unsupported(locator, 'Per-glyph text positions are not supported.');
        const [x, y] = apply(local, [numberOf(a.x), numberOf(a.y)]);
        const anchor = style['text-anchor'] === 'middle' || style['text-anchor'] === 'end' ? style['text-anchor'] : 'start';
        const weight = style['font-weight'] ?? '';
        const family = style['font-family'] ?? 'sans-serif';
        const bold = weight === 'bold' || numberOf(weight) >= 600 || /\bbold\b/i.test(family);
        const italic = style['font-style'] === 'italic' || style['font-style'] === 'oblique';
        if (child.text.trim()) {
          if (bold) simplify('bold', 'Bold text became regular editable text.');
          if (italic) simplify('italic', 'Italic or oblique text became regular editable text.');
        }
        result.primitives.push({
          ...base, kind: 'text', x, y, text: child.text.replace(/ /g, ' '),
          fontSize: numberOf(style['font-size'], 14) * local[0], fontFamily: family,
          bold, italic,
          anchor, ...(a.textLength ? { textLength: numberOf(a.textLength) * local[0] } : {}),
          paint: paintOf(child, style, locator, true, local),
        });
      } else {
        const href = a.href ?? a['xlink:href'] ?? '';
        const mimeType = /^data:([^;,]+);base64,/.exec(href)?.[1] ?? '';
        if (!IMAGE_TYPES.has(mimeType)) throw unsupported(locator, 'Only embedded PNG, JPEG, GIF, WebP or SVG images can be transferred.');
        if (!isAxisAligned(local)) throw unsupported(locator, 'A rotated or skewed image cannot be transferred.');
        const [x, y] = apply(local, [numberOf(a.x), numberOf(a.y)]);
        result.primitives.push({
          ...base, kind: 'image', href, mimeType, paint: paintOf(child, style, locator, false, local),
          box: { x, y, width: numberOf(a.width) * local[0], height: numberOf(a.height) * local[3] },
        });
      }
    }
  };
  visit(root, IDENTITY, {}, undefined, undefined, '/svg');
  if (!result.primitives.length) throw unsupported('/svg', 'The SVG contains nothing to transfer.');
  return result;
}

/** Bounding box of any primitive in scene coordinates. */
export function primitiveBox(primitive: Primitive): Box {
  switch (primitive.kind) {
    case 'rect':
    case 'ellipse':
    case 'image':
      return primitive.box;
    case 'outline':
      return boundsOf(primitive.points);
    case 'text': {
      const width = primitive.textLength ?? primitive.text.length * primitive.fontSize * 0.55;
      const left = primitive.anchor === 'middle' ? primitive.x - width / 2 : primitive.anchor === 'end' ? primitive.x - width : primitive.x;
      return { x: left, y: primitive.y - primitive.fontSize * 0.8, width, height: primitive.fontSize };
    }
  }
}
