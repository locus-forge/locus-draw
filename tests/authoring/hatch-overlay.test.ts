import { describe, expect, it } from "vitest";
import { Bounds, Scene, addHatchOverlay, layout } from "../../src/index.js";

function lineEndpoints(element: Record<string, unknown>): [[number, number], [number, number]] {
  const x = Number(element.x);
  const y = Number(element.y);
  const pts = element.points as Array<[number, number]>;
  return [
    [x + pts[0][0], y + pts[0][1]],
    [x + pts[1][0], y + pts[1][1]],
  ];
}

describe("addHatchOverlay", () => {
  it("clips every diagonal line strictly inside the padded rectangle and applies styling options", () => {
    const scene = new Scene({ target: "t3-html", seed: 11 });
    const rect = { x: 20, y: 40, width: 120, height: 60 };
    const block = addHatchOverlay(scene, rect, {
      step: 12,
      pad: 6,
      color: "#64748b",
      strokeWidth: 1.5,
      opacity: 35,
      roughness: 0,
    });

    expect(block.elements.length).toBeGreaterThan(0);
    expect(layout.addHatchOverlay).toBe(addHatchOverlay);

    const minX = rect.x + 6;
    const minY = rect.y + 6;
    const maxX = rect.x + rect.width - 6;
    const maxY = rect.y + rect.height - 6;

    for (const el of block.elements) {
      expect(el.type).toBe("line");
      expect(el.strokeColor).toBe("#64748b");
      expect(el.strokeWidth).toBe(1.5);
      expect(el.opacity).toBe(35);
      expect(el.roughness).toBe(0);
      expect(el.roundness).toBeNull();
      const [[x1, y1], [x2, y2]] = lineEndpoints(el);
      expect(x1).toBeGreaterThanOrEqual(minX - 1e-9);
      expect(x1).toBeLessThanOrEqual(maxX + 1e-9);
      expect(x2).toBeGreaterThanOrEqual(minX - 1e-9);
      expect(x2).toBeLessThanOrEqual(maxX + 1e-9);
      expect(y1).toBeGreaterThanOrEqual(minY - 1e-9);
      expect(y1).toBeLessThanOrEqual(maxY + 1e-9);
      expect(y2).toBeGreaterThanOrEqual(minY - 1e-9);
      expect(y2).toBeLessThanOrEqual(maxY + 1e-9);
      // Rising "/" diagonal: dx > 0 and dy < 0 with |dx| === |dy|
      expect(x2 - x1).toBeGreaterThan(0);
      expect(y2 - y1).toBeCloseTo(-(x2 - x1), 8);
    }
  });

  it("accepts Bounds, PlacedBlock, ElementLike, and { x, y, w, h } rectangles deterministically", () => {
    const s1 = new Scene({ seed: 77, now: 0 });
    const r1 = s1.rect(10, 15, 100, 50);
    const b1 = addHatchOverlay(s1, r1, { step: 10, pad: 5 });

    const s2 = new Scene({ seed: 77, now: 0 });
    s2.rect(10, 15, 100, 50);
    const b2 = addHatchOverlay(s2, new Bounds(10, 15, 100, 50), { step: 10, pad: 5 });

    const s3 = new Scene({ seed: 77, now: 0 });
    const frame3 = s3.rect(10, 15, 100, 50);
    const b3 = addHatchOverlay(s3, s3.group([frame3]), { step: 10, pad: 5 });

    const s4 = new Scene({ seed: 77, now: 0 });
    s4.rect(10, 15, 100, 50);
    const b4 = addHatchOverlay(s4, { x: 10, y: 15, w: 100, h: 50 }, { step: 10, pad: 5 });

    const coords = (els: Record<string, unknown>[]) => els.map(lineEndpoints);
    expect(coords(b2.elements)).toEqual(coords(b1.elements));
    expect(coords(b3.elements)).toEqual(coords(b1.elements));
    expect(coords(b4.elements)).toEqual(coords(b1.elements));
  });

  it("supports backslash direction, grouping, empty inner rects, and renders cleanly to HTML", () => {
    const scene = new Scene({ target: "t3-html", seed: 19 });
    const card = scene.rect(0, 0, 140, 70, { backgroundColor: "#f8fafc", color: "#64748b" });
    const hatch = addHatchOverlay(scene, card, { step: 14, pad: 4, direction: "\\", group: true });

    expect(hatch.elements.length).toBeGreaterThan(0);
    const sharedGroup = (hatch.elements[0].groupIds as string[])[0];
    expect(sharedGroup).toBeTruthy();
    for (const el of hatch.elements) {
      expect(el.groupIds).toContain(sharedGroup);
      const [[x1, y1], [x2, y2]] = lineEndpoints(el);
      // Falling "\" diagonal: dx > 0 and dy > 0 with dx === dy
      expect(x2 - x1).toBeGreaterThan(0);
      expect(y2 - y1).toBeCloseTo(x2 - x1, 8);
    }

    const empty = addHatchOverlay(scene, { x: 0, y: 0, width: 10, height: 10 }, { pad: 6 });
    expect(empty.elements).toEqual([]);

    const tiny = addHatchOverlay(scene, { x: 0, y: 0, width: 12, height: 12 }, { pad: 4, step: 20 });
    expect(tiny.elements).toEqual([]);

    const negative = addHatchOverlay(scene, { x: -120, y: -80, width: 60, height: 40 }, { pad: 0, step: 15 });
    expect(negative.elements.length).toBeGreaterThan(0);
    for (const el of negative.elements) {
      const [[x1, y1], [x2, y2]] = lineEndpoints(el);
      expect(x1).toBeGreaterThanOrEqual(-120 - 1e-9);
      expect(x2).toBeLessThanOrEqual(-60 + 1e-9);
      expect(y1).toBeLessThanOrEqual(-40 + 1e-9);
      expect(y2).toBeGreaterThanOrEqual(-80 - 1e-9);
    }

    const { artifact, diagnostics } = scene.renderHtml({ title: "Hatched Card" });
    expect(diagnostics).toEqual([]);
    expect(artifact.pages[0].svg).toContain('opacity="0.4"');
  });

  it("validates geometry and option bounds", () => {
    const scene = new Scene();
    expect(() => addHatchOverlay(scene, { x: Number.NaN, y: 0, width: 50, height: 50 })).toThrow(/finite/);
    expect(() => addHatchOverlay(scene, { x: null as unknown as number, y: 0, width: 50, height: 50 })).toThrow(/finite/);
    expect(() => addHatchOverlay(scene, { x: 0, y: 0, width: 50, height: 50 }, { step: 0 })).toThrow(/step/);
    expect(() => addHatchOverlay(scene, { x: 0, y: 0, width: 50, height: 50 }, { pad: -1 })).toThrow(/pad/);
    expect(() => addHatchOverlay(scene, { x: 0, y: 0, width: 50, height: 50 }, { strokeWidth: 0 })).toThrow(/strokeWidth/);
    expect(() => addHatchOverlay(scene, { x: 0, y: 0, width: 50, height: 50 }, { opacity: 120 })).toThrow(/opacity/);
    expect(() => addHatchOverlay(scene, { x: 0, y: 0, width: 50, height: 50 }, { roughness: -1 })).toThrow(/roughness/);
    expect(() => addHatchOverlay(scene, { x: 0, y: 0, width: 50, height: 50 }, { direction: "horizontal" as "/" })).toThrow(/direction/);
  });
});
