import { expect, it } from 'vitest';
import { createNativeGuide } from '../../src/presentation/nativeGuide.js';
import { cardLayout } from '../../src/presentation/cards/geometry.js';
import { savedCardTemplate } from '../../src/presentation/cards/template.js';
import { resolveNativePresentation } from '../../src/presentation/nativePresentation.js';
import type { DrawNode } from '../../src/scene/types.js';

it('measures document copy clear of the body fold', () => {
  const template = savedCardTemplate('editorial-v2');
  const node: DrawNode = { id: 'report', kind: 'artifact', label: 'Report', status: 'current', technical: { type: 'Artifact' } };
  const resolved = resolveNativePresentation(node, { template });
  const layout = cardLayout(node, { ...resolved, body: 'document' }, {}, 320, template);
  for (const tier of layout.tiers) expect(tier.inset + tier.width).toBeLessThanOrEqual(320 - 24);
});

it('draws a folded document and authored stroke widths in the native guide', () => {
  const elements = createNativeGuide({ id: 'test', presentationProfile: 'editorial-v2' },
    new Map([['a', { x: 0, y: 0, width: 400, height: 128 }]]),
    { title: 'Key', scope: '', claims: '', orderHint: '', fillLabel: '', appearance: '',
      roles: [{ id: 'file', label: 'Artifact', body: 'document', shape: 'rectangle', fill: '#fff', stroke: '#111',
        ink: '#111', panel: '#eee', strokeStyle: 'dashed', strokeWidth: 2 }],
      relationKeys: [{ id: 'support', label: 'Supports', stroke: '#222', arrowhead: 'arrow', strokeWidth: 1.7 }] },
    text => text, (_model, role) => role);
  expect(elements.find(e => e.id.endsWith('file:sample'))?.backgroundColor).toBe('transparent');
  expect(elements.find(e => e.id.endsWith('file:card-outline'))).toMatchObject({ type: 'line', strokeWidth: 2, strokeStyle: 'dashed', backgroundColor: '#fff' });
  expect(elements.find(e => e.id.endsWith('file:card-fold'))?.points).toHaveLength(3);
  expect(elements.find(e => e.id.endsWith('support:sample'))).toMatchObject({ strokeWidth: 1.7, endArrowhead: 'arrow' });
});

it.each([['#123', ':112233'], ['navy', ':000080'], ['var(--ink)', '']])(
  'renders prepared guide ink %s without inserting CSS into the image key', (ink, suffix) => {
    const iconId = 'arch_terminal_03-01';
    const elements = createNativeGuide({ id: 'example', presentationProfile: 'editorial-v4' },
      new Map([['a', { x: 0, y: 0, width: 320, height: 100 }]]),
      { title: 'Key', scope: '', claims: '', orderHint: '', fillLabel: '', appearance: '',
        roles: [{ id: 'cli', label: 'CLI', shape: 'rectangle', fill: '#fff', stroke: '#111',
          panel: '#eee', ink, iconId }], relationKeys: [] }, text => text, (_model, role) => role);
    expect(elements.find(el => el.type === 'image')?.fileId).toBe('draw-icon:v1:' + iconId + suffix);
  });
