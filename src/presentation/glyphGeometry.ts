import type { SceneElementView } from '../scene/types.js';

type ElementGeometry = Omit<Pick<SceneElementView, 'type' | 'x' | 'y' | 'width' | 'height' | 'points'
  | 'angle' | 'fontSize' | 'containerId' | 'startBinding' | 'endBinding' | 'boundElements' | 'startArrowhead' | 'endArrowhead' | 'isDeleted'>, 'type'> & { type?: string };

/** Keep a glyph's authored native topology and relative geometry under whole
 * group translation, rotation and scaling. It cannot become a different symbol. */
export function sameGlyphPart(actual: ElementGeometry, wanted: ElementGeometry, owner: ElementGeometry | undefined, expectedOwner: ElementGeometry | undefined) {
  if (!owner || !expectedOwner || owner.width! <= 0 || owner.height! <= 0) return false;
  if (actual.containerId || actual.startBinding || actual.endBinding || actual.boundElements?.length || actual.startArrowhead || actual.endArrowhead) return false;
  const angle = (actual.angle || 0) - (owner.angle || 0);
  if (Math.abs(Math.sin(angle)) > 0.00001 || Math.cos(angle) < 0.99999) return false;
  const dx = actual.x + actual.width! / 2 - owner.x - owner.width! / 2;
  const dy = actual.y + actual.height! / 2 - owner.y - owner.height! / 2;
  const cos = Math.cos(owner.angle || 0), sin = Math.sin(owner.angle || 0);
  const local = [dx * cos + dy * sin, -dx * sin + dy * cos];
  const expected = [wanted.x + wanted.width! / 2 - expectedOwner.x - expectedOwner.width! / 2,
    wanted.y + wanted.height! / 2 - expectedOwner.y - expectedOwner.height! / 2];
  const scale = [owner.width! / expectedOwner.width!, owner.height! / expectedOwner.height!];
  if (local.some((value, i) => Math.abs(value - expected[i] * scale[i]) > 0.75)) return false;
  if (Math.abs(actual.width! - wanted.width! * scale[0]) > 0.75 || Math.abs(actual.height! - wanted.height! * scale[1]) > 0.75) return false;
  if (wanted.points) {
    if (!Array.isArray(actual.points) || actual.points.length !== wanted.points.length) return false;
    if (!actual.points.every((point, i) => Array.isArray(point) && point.length === 2 && point.every((value, axis) => Number.isFinite(value) && Math.abs(value - wanted.points![i][axis] * scale[axis]) <= 0.75))) return false;
  }
  return true;
}

/** A card icon may follow one uniform whole-card transform, but its primitive
 * type, authored proportions and slot-relative geometry remain fixed. */
export function sameCardGlyphPart(actual: ElementGeometry | undefined, wanted: ElementGeometry | undefined, owner: ElementGeometry | undefined, expectedOwner: ElementGeometry | undefined) {
  if (!actual || !wanted || actual.type !== wanted.type || !owner || !expectedOwner
    || expectedOwner.width! <= 0 || expectedOwner.height! <= 0) return false;
  const scaleX = owner.width! / expectedOwner.width!;
  const scaleY = owner.height! / expectedOwner.height!;
  return Number.isFinite(scaleX) && Number.isFinite(scaleY)
    && Math.abs(scaleX - scaleY) < 0.00001
    && sameGlyphPart(actual, wanted, owner, expectedOwner);
}

/** A generated key label stays beside its own sample. Protect the local
 * association without fixing the key item's location within the whole scene. */
export function sameKeyLabelAnchor(actual: ElementGeometry, wanted: ElementGeometry, sample: ElementGeometry | undefined, expectedSample: ElementGeometry | undefined) {
  if (!sample || sample.isDeleted || !expectedSample) return false;
  const extent = (element: ElementGeometry, axis: 0 | 1) => element[axis === 0 ? 'width' : 'height']
    ?? Math.max(...element.points!.map(point => point[axis])) - Math.min(...element.points!.map(point => point[axis]));
  const width = extent(expectedSample, 0), height = extent(expectedSample, 1);
  if (width <= 0 || sample.width! <= 0) return false;
  const angle = (actual.angle || 0) - (sample.angle || 0);
  if (Math.abs(Math.sin(angle)) > 0.00001 || Math.cos(angle) < 0.99999) return false;
  const dx = actual.x + actual.width! / 2 - sample.x - sample.width! / 2;
  const dy = actual.y + actual.height! / 2 - sample.y - sample.height! / 2;
  const cos = Math.cos(sample.angle || 0), sin = Math.sin(sample.angle || 0);
  const local = [dx * cos + dy * sin - actual.width! / 2, -dx * sin + dy * cos - actual.height! / 2];
  // Official 0.18.1 restore normalizes a 26px arrow frame with points
  // [0.5, 25.5] to x + 0.5 / width 25. Its world center and label stay put.
  // Text size tracks whole-item proportional scaling without mistaking that
  // equivalent point normalization for a resize. Keep shape-key axes intact.
  const expected = [wanted.x - expectedSample.x - width / 2, wanted.y - expectedSample.y - height / 2];
  const textScale = actual.fontSize! / wanted.fontSize!;
  // A relation sample and its label may transform only as one key item. Keep
  // the captured Excalidraw 26 → 25 px normalization, but do not let a changed
  // arrow route manufacture an independent scale while its label stays fixed.
  const unscaledWidth = sample.width! / textScale;
  if (sample.type === 'arrow'
    && Math.abs(unscaledWidth - width) > 0.75
    && Math.abs(unscaledWidth - (width - 1)) > 0.75) return false;
  const scale = sample.type === 'arrow'
    ? [textScale, textScale]
    : [sample.width! / width, sample.height! / height];
  return local.every((value, axis) => Number.isFinite(value)
    && Math.abs(value - expected[axis] * scale[axis]) <= 0.75);
}
