import type { Box } from '../graph-layout/types.js';
import type { DrawingModel, DrawNode, DrawLayoutInput, SceneElementView } from '../scene/types.js';
import type { SourceStatus } from '../source/types.js';
import type { CardOptions } from './cards/template.js';
import type { GuideOptions } from './nativeGuide.js';
import { ARCHIMATE_PROFILE } from '../presentation/profiles.js';
import { createNativeGuide } from './nativeGuide.js';
import {
  nativeCardLayout,
  nativeShape,
} from './nativePresentation.js';
import { isDecisionNode } from '../presentation/profiles.js';
import { isDiagramPresentationProfile } from '../presentation/profiles.js';
import { diagramLanguage, presentationLabels, PRESENTATION_LANGUAGES } from './cards/labels.js';

export { glyphParts } from './nativePresentation.js';

export const normalizedText = (text: string) => text.replace(/\r\n?/g, '\n').replace(/\t/g, '        ');
export const nodeGroupId = (node: Pick<DrawNode, 'id'>) => `lm:node-group:${encodeURIComponent(node.id)}`;

export const nodeTextTiers = nativeCardLayout;

export const nodeShape = (node: DrawNode, _family: DrawLayoutInput['family'], options?: CardOptions) => nativeShape(node, options);

export function presentationStyle(status: SourceStatus) {
  return {
    strokeColor: '#334155',
    backgroundColor: '#f1f5f9',
    fillStyle: 'solid',
    strokeStyle: status === 'current' ? 'solid' as const : status === 'proposed' ? 'dashed' as const : 'dotted' as const,
    strokeWidth: 1.5,
    roughness: 0,
    opacity: 100,
  };
}

function nativeGuide(input: Pick<DrawingModel, 'guide'>) {
  if (!input.guide) throw new Error('Prepared reading-key content is required for this presentation.');
  return input.guide;
}

export function diagramGuide(model: Pick<DrawingModel, 'guide'>, _options?: CardOptions) {
  return nativeGuide(model);
}

// Application labels are wrapped once against the native route/font capacity.
// A prior character-count wrap can split a short guard again inside Excalidraw.
export const presentationEdgeLabel = (model: Pick<DrawingModel, 'presentationProfile' | 'layout'>, text: string) => model.presentationProfile === ARCHIMATE_PROFILE
  ? normalizedText(text) : wrapGuideText(text, model.layout?.family === 'sequence' ? 42 : 28);
export const guideElementId = (model: Pick<DrawingModel, 'id'>, role: string) => `lm:guide:${encodeURIComponent(model.id)}:${role}`;
export function guideTextSource(model: Pick<DrawingModel, 'guide' | 'presentationProfile' | 'id'>, id: string, _options?: CardOptions) {
  const guide = nativeGuide(model);
  const fixed = new Map([
    [guideElementId(model, 'title'), guide.title],
    [guideElementId(model, 'scope'), guide.scope],
    [guideElementId(model, 'key'), model.presentationProfile === ARCHIMATE_PROFILE ? guide.claims : `${guide.appearance} ${guide.claims}\n${guide.orderHint}`],
  ]);
  if (fixed.has(id)) return fixed.get(id);
  for (const [kind, items] of [['role', guide.roles], ['relation', guide.relationKeys]] as const) {
    for (const item of items) if (id === `${guideElementId(model, `key:${kind}:${encodeURIComponent(item.id)}`)}:label`) return item.label;
  }
  return undefined;
}
export const isGuideElement = (model: Pick<DrawingModel, 'id'>, element: { id: string }) => ['title', 'scope', 'key'].some(role => element.id === guideElementId(model, role))
    || element.id.startsWith(`${guideElementId(model, 'key')}:`);

/** Exact ce6cada src/adapter/presentation.js:96-110 wrapping retained only for
 * saved-file compatibility. It changes line breaks, never other whitespace. */
export function legacyCe6cadaOriginalText(text: string, limit: number, preferWholeWords = false) {
  return normalizedText(text).split('\n').flatMap(line => {
    const characters = [...line];
    if (!characters.length) return [''];
    const lines = [];
    while (characters.length > limit) {
      const candidate = characters.slice(0, limit + 1).join('');
      const space = candidate.lastIndexOf(' ');
      const cut = space >= (preferWholeWords ? 1 : limit / 2) ? space : limit;
      lines.push(characters.splice(0, cut).join(''));
      if (characters[0] === ' ') characters.shift();
    }
    lines.push(characters.join(''));
    return lines;
  }).join('\n');
}

export function wrapGuideText(text: string, limit: number, preferWholeWords = false) {
  return legacyCe6cadaOriginalText(text, limit, preferWholeWords);
}

export function createGuideSkeleton(model: DrawingModel, boxes: ReadonlyMap<string, Box>, graphElements: readonly SceneElementView[], options?: GuideOptions) {
  return createNativeGuide(model, boxes, nativeGuide(model), wrapGuideText, guideElementId, graphElements, options);
}
