import { describe, expect, it } from 'vitest';
import { parsePlantumlSource, printPlantumlSource, toDrawing, validateDiagramSource } from '../../src/source/index.js';
import { nativeCardLayout, nativeCardDecorations } from '../../src/presentation/nativePresentation.js';
import { modelCardTemplate } from '../../src/presentation/cards/template.js';
import { drawingModel } from '../../src/scene/input.js';

const title = 'Review the saved parcel records and explain when each destination first became available';
const text = `@startuml parcel-review
!include <C4/C4_Component>
!include locus-map.puml
LM_Profile("task-card-v1")
LM_Question("What does the review produce?")
title Parcel review
Component(review, "${title}", "Ready", "Check saved destinations against their known delivery dates.")
LM_Tag(review, "JOB-12")
LM_Outcome(review, "A list of matching records and explicit unknown dates.")
LM_Cell(review, 0, 0)
@enduml`;

describe('task cards through the public source route', () => {
  it('round-trips the complete title, description and separate outcome without aliases', () => {
    const source = parsePlantumlSource(text).source;
    const printed = printPlantumlSource(source);
    expect(printed).toContain('LM_Outcome(review,');
    expect(parsePlantumlSource(printed).source).toEqual(source);
    expect(source.nodes[0].label).toBe(title);
    expect(source.nodes[0].outcome).toBe('A list of matching records and explicit unknown dates.');
    const drawing = toDrawing(source);
    const template = modelCardTemplate({ ...drawing, presentationProfile: drawing.profile });
    expect(template.id).toBe('task-card-v1');
    const node = drawing.nodes[0];
    const layout = nativeCardLayout(node, {}, undefined, { template });
    const tier = (role: string) => layout.tiers.find((part: { role: string }) => part.role === role)!;
    expect(tier('tag').y).toBe(tier('technology').y);
    expect(tier('tag').inset).toBeLessThan(tier('technology').inset);
    expect(tier('name').originalText).toBe(title);
    expect(tier('name').text.replace(/\s+/g, ' ')).toBe(title);
    expect(tier('responsibility').y).toBeGreaterThan(tier('name').y);
    expect(tier('outcome').y).toBeGreaterThan(tier('responsibility').y);
    expect(tier('outcome').text).toContain('Outcome: A list');
    expect(nativeCardDecorations(node, { x: 0, y: 0, ...layout }, { template })).toHaveLength(1);
    expect(layout.glyph).toBe(null);
  });

  it('grows for long names and retains all title words beyond the old two-line budget', () => {
    const source = structuredClone(parsePlantumlSource(text).source);
    source.nodes[0].label = Array(12).fill('Complete destination record').join(' ').slice(0, 250);
    const drawing = toDrawing(source), template = modelCardTemplate({ ...drawing, presentationProfile: drawing.profile });
    const layout = nativeCardLayout(drawing.nodes[0], {}, undefined, { template });
    const name = layout.tiers.find((part: { role: string }) => part.role === 'name')!;
    expect(name.text.split('\n').length).toBeGreaterThan(2);
    expect(name.text.replace(/\s+/g, ' ')).toBe(source.nodes[0].label);
    expect(layout.height).toBeGreaterThan(template.card.minHeight);
  });

  it('localizes the expected-result row and omits it when no outcome was authored', () => {
    const source = structuredClone(parsePlantumlSource(text).source);
    source.language = 'ru';
    let drawing = toDrawing(source), template = modelCardTemplate({ ...drawing, presentationProfile: drawing.profile });
    let layout = nativeCardLayout(drawing.nodes[0], {}, undefined, { template });
    expect(layout.tiers.find((part: { role: string }) => part.role === 'outcome')!.text).toMatch(/^На выходе:/);
    delete source.nodes[0].outcome;
    drawing = toDrawing(source); template = modelCardTemplate({ ...drawing, presentationProfile: drawing.profile });
    layout = nativeCardLayout(drawing.nodes[0], {}, undefined, { template });
    expect(layout.tiers.some((part: { role: string }) => part.role === 'outcome')).toBe(false);
    expect(nativeCardDecorations(drawing.nodes[0], { x: 0, y: 0, ...layout }, { template })).toEqual([]);
  });

  it('refuses blank, malformed and oversized outcomes and keeps older profiles closed', () => {
    const source = structuredClone(parsePlantumlSource(text).source);
    for (const outcome of ['', ' ', 'x'.repeat(241), '<script>run()</script>']) {
      expect(() => validateDiagramSource({ ...source, nodes: [{ ...source.nodes[0], outcome }] })).toThrow();
    }
    expect(() => validateDiagramSource({ ...source, profile: 'c4-reference-v1' })).toThrow();
    const drawing = toDrawing(source);
    for (const outcome of ['', ' ', 'x'.repeat(241)]) {
      expect(() => drawingModel({ ...drawing, nodes: [{ ...drawing.nodes[0], technical: { ...drawing.nodes[0].technical, outcome } }] })).toThrow();
    }
  });
});
