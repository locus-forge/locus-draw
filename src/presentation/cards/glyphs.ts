import { C4_REFERENCE_PROFILE, isTitleFirstProfile } from '../profiles.js';
import type { Box } from '../../graph-layout/types.js';

/** Filled reference silhouettes built only from the admitted icon part roles. */
type GlyphPart = Box & {
  role: string;
  type: 'line' | 'rectangle' | 'ellipse';
  paint: 'transparent' | 'ink' | 'panel';
  points?: number[][];
};

export function glyphParts(glyph: string | null | undefined, size = 20,
  { legacy = false, template }: { legacy?: boolean; template?: object } = {}): GlyphPart[] {
  const id = (template as { id?: string } | undefined)?.id;
  if (isTitleFirstProfile(id)) return titleFirstGlyph(glyph, size);
  if (id === 'c4-modern-v1') return modernGlyphParts(glyph, size);
  if (id === 'c4-2b' || id === 'editorial-v3') return c4GlyphParts(glyph, size);
  if (id === C4_REFERENCE_PROFILE) return c4ReferenceGlyphParts(glyph, size);
  let parts: GlyphPart[];
  if (glyph === 'application-process') parts = [{ role: 'icon-body', type: 'line', x: 1, y: 5, width: 26, height: 18, points: [[0, 4], [16, 4], [16, 0], [26, 9], [16, 18], [16, 14], [0, 14], [0, 4]], paint: 'transparent' }];
  else if (glyph === 'application-component') parts = [{ role: 'icon-body', type: 'rectangle', x: 7, y: 2, width: 19, height: 24, paint: 'transparent' }, { role: 'icon-detail', type: 'rectangle', x: 2, y: 6, width: 10, height: 5, paint: 'panel' }, { role: 'icon-tab', type: 'rectangle', x: 2, y: 17, width: 10, height: 5, paint: 'panel' }];
  else if (glyph === 'data-object') parts = [{ role: 'icon-body', type: 'rectangle', x: 2, y: 2, width: 24, height: 24, paint: 'transparent' }, { role: 'icon-detail', type: 'line', x: 2, y: 8, width: 24, height: 0, points: [[0, 0], [24, 0]], paint: 'transparent' }];
  else if (glyph === 'person') parts = [
      { role: 'icon-body', type: 'ellipse', x: 0, y: 0, width: 72, height: 72, paint: 'transparent' },
      { role: 'icon-detail', type: 'ellipse', x: 25.2, y: 14.4, width: 21.6, height: 21.6, paint: 'ink' },
      { role: 'icon-tab', type: 'line', x: 14.4, y: 61.2, width: 43.2, height: 21.6,
        points: [[0, 0], [3.6, -10.8], [10.8, -18], [21.6, -21.6], [32.4, -18], [39.6, -10.8], [43.2, 0], [0, 0]], paint: 'ink' },
    ];
  else if (glyph === 'software-system') parts = [
    { role: 'icon-body', type: 'rectangle', x: 2, y: 3, width: 24, height: 22, paint: 'ink' },
    { role: 'icon-detail', type: 'rectangle', x: 6, y: 8, width: 6, height: 12, paint: 'panel' },
    { role: 'icon-tab', type: 'rectangle', x: 16, y: 8, width: 6, height: 12, paint: 'panel' },
  ];
  else if (glyph === 'container') parts = [
    { role: 'icon-body', type: 'rectangle', x: 2, y: 3, width: 24, height: 22, paint: 'ink' },
    { role: 'icon-detail', type: 'rectangle', x: 6, y: 11, width: 16, height: 10, paint: 'panel' },
  ];
  else if (glyph === 'component' && !legacy) parts = [
    { role: 'icon-body', type: 'line', x: 2, y: 1, width: 24, height: 26,
      points: [[12, 0], [24, 6.5], [24, 19.5], [12, 26], [0, 19.5], [0, 6.5], [12, 0]], paint: 'transparent' },
    { role: 'icon-detail', type: 'line', x: 2, y: 7.5, width: 24, height: 6.5,
      points: [[0, 0], [12, 6.5], [24, 0]], paint: 'transparent' },
    { role: 'icon-tab', type: 'line', x: 14, y: 14, width: 0, height: 13,
      points: [[0, 0], [0, 13]], paint: 'transparent' },
  ];
  else if (glyph === 'component') parts = [
    { role: 'icon-body', type: 'rectangle', x: 7, y: 2, width: 18, height: 24, paint: 'ink' },
    { role: 'icon-detail', type: 'rectangle', x: 2, y: 6, width: 10, height: 5, paint: 'panel' },
    { role: 'icon-tab', type: 'rectangle', x: 2, y: 17, width: 10, height: 5, paint: 'panel' },
  ];
  else if (glyph === 'data-store') parts = [
    { role: 'icon-body', type: 'line', x: 3, y: 6, width: 22, height: 20,
      points: [[0, 0], [0, 15], [3, 18], [11, 20], [19, 18], [22, 15], [22, 0], [0, 0]], paint: 'ink' },
    { role: 'icon-detail', type: 'ellipse', x: 3, y: 2, width: 22, height: 8, paint: 'panel' },
  ];
  else if (glyph === 'artifact') parts = [
    { role: 'icon-body', type: 'line', x: 4, y: 2, width: 20, height: 24,
      points: [[0, 0], [13, 0], [20, 7], [20, 24], [0, 24], [0, 0]], paint: 'panel' },
    { role: 'icon-detail', type: 'line', x: 17, y: 2, width: 7, height: 7,
      points: [[0, 0], [0, 7], [7, 7]], paint: 'ink' },
  ];
  else if (glyph === 'decision') parts = [{ role: 'icon-body', type: 'line', x: 1, y: 1, width: 26, height: 26, points: [[13, 0], [26, 13], [13, 26], [0, 13], [13, 0]], paint: 'transparent' }];
  else return [];
  const scale = size / (glyph === 'person' ? 72 : 28);
  return parts.map(part => ({ ...part, x: part.x * scale, y: part.y * scale,
    width: part.width * scale, height: part.height * scale,
    ...(part.points ? { points: part.points.map(point => point.map(value => value * scale)) } : {}) }));
}
export const iconRole = (role: string) => ['icon-body', 'icon-detail', 'icon-tab', 'icon-badge'].includes(role);



/** Selected 2B line icons. Historical glyphs above remain version-specific. */
function c4GlyphParts(glyph: string | null | undefined, size: number): GlyphPart[] {
  const ellipse = (role: string, x: number, y: number, width: number, height: number): GlyphPart => ({role,type:'ellipse',x,y,width,height,paint:'transparent'});
  const line = (role: string, x: number, y: number, points: number[][]): GlyphPart => ({role,type:'line',x,y,
    width:Math.max(...points.map(p=>p[0]))-Math.min(...points.map(p=>p[0])),
    height:Math.max(...points.map(p=>p[1]))-Math.min(...points.map(p=>p[1])),points,paint:'transparent'});
  let parts: GlyphPart[];
  if (glyph === 'software-system') parts=[ellipse('icon-body',2,2,24,24),ellipse('icon-detail',8,2,12,24),line('icon-tab',2,14,[[0,0],[24,0]])];
  else if (glyph === 'container') parts=[{role:'icon-body',type:'rectangle',x:2,y:4,width:24,height:20,paint:'transparent'},line('icon-detail',2,10,[[0,0],[24,0]]),line('icon-tab',7,4,[[0,0],[0,6],[5,6],[5,0]])];
  else if (glyph === 'person') parts=[ellipse('icon-body',9,2,10,10),line('icon-detail',4,26,[[0,0],[0,-5],[2,-9],[7,-11],[13,-11],[18,-9],[20,-5],[20,0]])];
  else {
    // The cube, document and cylinder share the established primitive topology;
    // use outlines rather than the old filled silhouettes for the selected set.
    return glyphParts(glyph,size).map(part=>({...part,paint:'transparent'}));
  }
  const scale=size/28;
  return parts.map(part=>({...part,x:part.x*scale,y:part.y*scale,width:part.width*scale,height:part.height*scale,
    ...(part.points?{points:part.points.map(point=>point.map(value=>value*scale))}:{})}));
}

/** Modern role marks use 21-unit outlines inside a 34-unit panel. */
function modernGlyphParts(glyph: string | null | undefined, size: number): GlyphPart[] {
  const outlines: Record<string, number[][][]> = {
    component: [[[3,4],[18,4],[18,17],[3,17],[3,4]], [[3,9],[18,9]], [[9,9],[9,17]]],
    'software-system': [[[10,4],[3,4],[3,18],[17,18],[17,11]], [[9,12],[18,3],[12,3]], [[18,3],[18,9]]],
    'data-store': [[[4,5],[17,5]], [[4,10],[17,10]], [[4,15],[17,15]]],
    decision: [[[3,11],[8,16],[18,5]]],
  };
  const paths = glyph && Object.hasOwn(outlines, glyph) ? outlines[glyph] : undefined;
  if (!paths) return c4GlyphParts(glyph, size);
  const scale = size / 21;
  return paths.map((path, i) => {
    const [x, y] = path[0];
    const xs = path.map(p => p[0]), ys = path.map(p => p[1]);
    return { role: ['icon-body', 'icon-detail', 'icon-tab'][i], type: 'line', paint: 'transparent',
      x: x * scale, y: y * scale, width: (Math.max(...xs) - Math.min(...xs)) * scale,
      height: (Math.max(...ys) - Math.min(...ys)) * scale, points: path.map(([px, py]) => [(px-x)*scale, (py-y)*scale]) };
  });
}

/** Coordinates are on a shared 24-unit grid. Each path becomes an editable scene part. */
function titleFirstGlyph(glyph: string | null | undefined, size: number): GlyphPart[] {
  type Outline = ['ellipse' | 'rectangle', number, number, number, number] | ['line', ...[number, number][]];
  const outlines: Record<string, Outline[]> = {
    person: [['ellipse', 8, 2, 8, 8], ['line', [3, 22], [3, 19], [5, 15], [9, 13], [15, 13], [19, 15], [21, 19], [21, 22]]],
    'software-system': [['rectangle', 2, 3, 20, 18], ['rectangle', 5, 8, 5, 8], ['rectangle', 14, 8, 5, 8]],
    container: [['rectangle', 2, 4, 20, 16], ['line', [2, 9], [22, 9]]],
    component: [['line', [12, 2], [21, 7], [21, 17], [12, 22], [3, 17], [3, 7], [12, 2]],
      ['line', [3, 7], [12, 12], [21, 7]], ['line', [12, 12], [12, 22]]],
    'data-store': [['ellipse', 3, 2, 18, 7], ['line', [3, 5.5], [3, 18], [5, 20], [9, 21.5], [15, 21.5], [19, 20], [21, 18], [21, 5.5]]],
    artifact: [['line', [5, 2], [14, 2], [20, 8], [20, 22], [5, 22], [5, 2]], ['line', [14, 2], [14, 8], [20, 8]]],
    decision: [['line', [12, 2], [22, 12], [12, 22], [2, 12], [12, 2]]],
  };
  if (!glyph || !Object.hasOwn(outlines, glyph)) return [];
  const scale = size / 24;
  return outlines[glyph].map((outline, index) => {
    const role = ['icon-body', 'icon-detail', 'icon-tab'][index];
    if (outline[0] !== 'line') {
      const [type, x, y, w, h] = outline;
      return { role, type, x: x * scale, y: y * scale, width: w * scale, height: h * scale, paint: 'transparent' };
    }
    const [, ...path] = outline;
    const [x, y] = path[0];
    const xs = path.map(p => p[0]), ys = path.map(p => p[1]);
    return { role, type: 'line', paint: 'transparent', x: x * scale, y: y * scale,
      width: (Math.max(...xs) - Math.min(...xs)) * scale, height: (Math.max(...ys) - Math.min(...ys)) * scale,
      points: path.map(([px, py]) => [(px - x) * scale, (py - y) * scale]) };
  });
}

/** Canonical centered C4 Person silhouette (head circle + rounded shoulders) on a 36-unit grid. */
function c4ReferenceGlyphParts(glyph: string | null | undefined, size: number): GlyphPart[] {
  if (glyph !== 'person') return [];
  const scale = size / 36;
  const shoulders: [number, number][] = [
    [15, 0], [19.5, 0.3], [23.5, 1.5], [26.8, 3.8], [28.9, 7.0], [29.8, 10.6],
    [30, 14.5], [29.4, 16.2], [27.8, 17], [2.2, 17], [0.6, 16.2], [0, 14.5],
    [0.2, 10.6], [1.1, 7.0], [3.2, 3.8], [6.5, 1.5], [10.5, 0.3], [15, 0],
  ];
  return [
    { role: 'icon-body', type: 'ellipse', x: 11 * scale, y: 1 * scale, width: 14 * scale, height: 14 * scale, paint: 'ink' },
    { role: 'icon-detail', type: 'line', x: 3 * scale, y: 18 * scale, width: 30 * scale, height: 17 * scale,
      points: shoulders.map(([px, py]) => [px * scale, py * scale]), paint: 'ink' },
  ];
}
