import type { DrawProfile, SceneElementView } from '../scene/types.js';
import { ARCHIMATE_PROFILE } from '../presentation/profiles.js';
import { isGuideElement } from './presentation.js';
import { stableSeed } from './identity.js';
import { isDiagramPresentationProfile } from '../presentation/profiles.js';

type ConversionSource = Pick<SceneElementView, 'id'> & Partial<Pick<SceneElementView,
  'type' | 'x' | 'y' | 'width' | 'height' | 'part' | 'text' | 'originalText' | 'textAlign' |
  'containerId' | 'points' | 'roundness'>>;

/** Normalize official conversion bookkeeping, without weakening JSON validation. */
export function normalizeConvertedElements<T extends { id: string; type: string; customData?: unknown }>(elements: readonly T[], sourceSkeleton?: readonly ConversionSource[]): T[] {
  // Only createScene's fresh official conversion supplies this source. Loaded
  // or edited scenes must retain their actual channels for strict drift checks.
  const sources = new Map((sourceSkeleton ?? []).map(element => [element.id, element]));
  const diagram = (sourceSkeleton ?? []).some(element => isDiagramPresentationProfile(element.part?.presentation));
  return elements.map(element => {
    const normalized = { ...element, seed: stableSeed(element.id), version: 1, versionNonce: stableSeed(`${element.id}:version`), updated: 1 };
    const source = sources.get(element.id);
    if (element.type === 'text' && source && typeof source.originalText === 'string') {
      Object.assign(normalized, { text: source.text, originalText: source.originalText });
      // 2B uses an explicit centered text allocation. Its x is the left edge,
      // not the converter's point-anchor; retain the measured multiline box.
      if (source.part?.kind === 'node' && source.textAlign === 'center') {
        Object.assign(normalized, { x: source.x, y: source.y, width: source.width,
          height: source.height, autoResize: false });
      }
      if (source.part?.kind === 'node' && diagram) {
        Object.assign(normalized, { x: source.x, y: source.y, width: source.width,
          height: source.height, autoResize: false, containerId: null });
      }
      if (source.part?.kind === 'edge' && source.part.role === 'label' && source.containerId == null) {
        Object.assign(normalized, { x: source.x, y: source.y, width: source.width,
          height: source.height, autoResize: false, containerId: null });
      }
      if (source.part?.kind === 'page') {
        Object.assign(normalized, { x: source.x, y: source.y, width: source.width,
          height: source.height, autoResize: false, containerId: null });
      }
    }
    // The official converter binds labels and endpoints against the supplied
    // path, then nudges both endpoints by 0.5 using the final segment's
    // direction. Restore the fresh skeleton path so authored ports and
    // waypoints remain exact. Width/height are path-derived and must follow
    // the restored points. The converter's completed lastCommittedPoint is
    // null; its endpoint focus/gap already describe the supplied skeleton
    // path. Bound-text paint position is derived from that path's middle.
    if (element.type === 'arrow' && source?.type === 'arrow' && Array.isArray(source.points)) {
      const points = source.points.map(point => [...point]);
      const xs = points.map(point => point[0]), ys = points.map(point => point[1]);
      Object.assign(normalized, {
        x: source.x,
        y: source.y,
        points,
        roundness: source.roundness ?? null,
        width: Math.max(...xs) - Math.min(...xs),
        height: Math.max(...ys) - Math.min(...ys),
      });
    }
    // Excalidraw 0.18.1 _newElementBase always owns this optional property,
    // even for unbound text without metadata. Undefined is not JSON: omit the
    // absent field rather than invent a semantic mapping or relax persistence.
    if (Object.hasOwn(normalized, 'customData') && normalized.customData === undefined) delete normalized.customData;
    return normalized;
  });
}

/** Existing profiles keep reading context outside the canvas. The application
 * subset's native notation key is required in the saved/exported scene. */
export function selectOfficialSceneElements<T extends { id: string }>(model: { id: string; presentationProfile?: DrawProfile }, skeleton: T[]): T[] {
  return model.presentationProfile === ARCHIMATE_PROFILE ? skeleton : skeleton.filter(element => !isGuideElement(model, element));
}
