import { color as cssColor } from 'd3-color';
import { handwrittenElement } from '../scene/handwritten.js';
import type { TransferAddress, TransferElement } from './scene.js';

function painted(color: unknown, behind: number[]): number[] | undefined {
  const rgb = typeof color === 'string' && cssColor(color)?.rgb();
  if (!rgb || !rgb.opacity) return;
  return [rgb.r, rgb.g, rgb.b].map((channel, i) => channel * rgb.opacity + behind[i]! * (1 - rgb.opacity));
}

function luminance(channels: number[]): number {
  const [r, g, b] = channels.map(value => {
    const x = value / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** Hatching exposes the page behind a card, including behind formerly reversed-out white text. */
export function handwrittenTransfer(elements: TransferElement[], background: string): TransferElement[] {
  const paper = painted(background, [255, 255, 255]) ?? [255, 255, 255];
  const light = luminance(paper);
  const ink = light > 0.179 ? '#000000' : '#ffffff';
  const hatchedGroups = new Set<string>();
  const styled = elements.map(element => {
    const address = (element.customData as {plantuml: TransferAddress}).plantuml;
    const card = ['shape', 'head'].includes(address.part);
    const result = handwrittenElement(element, card);
    if (result.fillStyle !== 'hachure') return result;
    const fill = painted(result.backgroundColor, paper);
    if (!fill) return { ...element };
    for (const group of element.groupIds as string[]) hatchedGroups.add(group);
    // Keep the source hue; on dark fills lighten the hatching against light paper (and vice versa).
    if (Math.abs(luminance(fill) - light) > 0.35) {
      result.backgroundColor = '#' + fill.map((v, i) => Math.round(v * 0.32 + paper[i]! * 0.68).toString(16).padStart(2, '0')).join('');
    }
    return result;
  });
  return styled.map(element => {
    if (element.type !== 'text' || !(element.groupIds as string[]).some(group => hatchedGroups.has(group))) return element;
    const color = painted(element.strokeColor, paper);
    if (!color) return element;
    const current = luminance(color);
    const contrast = (Math.max(light, current) + 0.05) / (Math.min(light, current) + 0.05);
    return contrast < 4.5 ? {...element, strokeColor: ink} : element;
  });
}
