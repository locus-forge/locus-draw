import { describe, expect, it, vi } from "vitest";
import {
  EXCALIFONT,
  MONOSPACE,
  PlacedBlock,
  SCENE_EPOCH,
  Scene,
  boundsFor,
  layout,
  legend,
  polylineIntersectsBounds,
} from "../../src/index.js";
import * as layoutEntry from "../../src/authoring/layout.js";
import { getElementMeta } from "../../src/authoring/htmlMeta.js";

function textTspanCounts(svg: string): Array<{ text: string; tspans: number }> {
  const results: Array<{ text: string; tspans: number }> = [];
  for (const match of svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)) {
    const inner = match[1];
    const tspans = [...inner.matchAll(/<tspan\b[^>]*>([\s\S]*?)<\/tspan>/g)];
    results.push({
      text: tspans.map((t) => t[1]).join(" | "),
      tspans: tspans.length,
    });
  }
  return results;
}

describe("layout.legend primitive", () => {
  it("exports legend from root index, layout namespace, and layout subpath entry", () => {
    expect(layout.legend).toBe(legend);
    expect(layoutEntry.legend).toBe(legend);
  });

  it("draws dot, rect, line, and dashed markers with accurate bounds and optional grouping", () => {
    const scene = new Scene({ seed: 21, now: SCENE_EPOCH });
    const block = legend(
      scene,
      40,
      30,
      [
        { label: "Active", color: "#2563eb", kind: "dot" },
        { label: "Hollow", color: "#0f766e", backgroundColor: "transparent", kind: "dot" },
        { label: "Region", color: "#2563eb", backgroundColor: "#eff6ff", kind: "rect" },
        { label: "Sync", color: "#334155", kind: "line" },
        { label: "Async", color: "#d97706", kind: "dashed" },
      ],
    );

    expect(block.bounds.left).toBe(40);
    expect(block.bounds.top).toBe(30);
    expect(block.bindingTarget).toBeUndefined();

    // 5 markers + 5 labels = 10 elements, all sharing one groupId
    expect(block.elements).toHaveLength(10);
    const groupIds = block.elements[0].groupIds as string[];
    expect(groupIds).toHaveLength(1);
    for (const el of block.elements) {
      expect(el.groupIds).toContain(groupIds[0]);
    }

    const ellipses = block.elements.filter((el) => el.type === "ellipse");
    const rects = block.elements.filter((el) => el.type === "rectangle");
    const lines = block.elements.filter((el) => el.type === "line");
    const texts = block.elements.filter((el) => el.type === "text");
    expect(ellipses).toHaveLength(2);
    expect(rects).toHaveLength(1);
    expect(lines).toHaveLength(2);
    expect(texts).toHaveLength(5);

    expect(ellipses[0].backgroundColor).toBe("#2563eb");
    expect(ellipses[1].backgroundColor).toBe("transparent");
    expect(rects[0].strokeColor).toBe("#2563eb");
    expect(rects[0].backgroundColor).toBe("#eff6ff");
    expect(lines[0].strokeStyle).toBe("solid");
    expect(lines[0].roundness).toBeNull();
    expect(lines[1].strokeStyle).toBe("dashed");
    expect(lines[1].roundness).toBeNull();

    // Strictly ordered left-to-right with zero overlap between adjacent items
    for (let i = 1; i < texts.length; i += 1) {
      const prevRight = Number(texts[i - 1].x) + Number(texts[i - 1].width);
      const markerOfI = block.elements[i * 2];
      expect(Number(markerOfI.x)).toBeGreaterThan(prevRight);
    }

    // group: false leaves newly created elements ungrouped
    const ungrouped = legend(scene, 40, 80, [{ label: "Bare", color: "#2563eb" }], { group: false });
    for (const el of ungrouped.elements) {
      expect(el.groupIds).toEqual([]);
    }
  });

  it("composes custom vector glyphs with mixed heights and centers them on the row midline", () => {
    const scene = new Scene({ style: "handwritten", seed: 22, now: SCENE_EPOCH });
    const block = layout.legend(
      scene,
      400,
      60,
      [
        { label: "Folder", glyph: (s, x, y) => layout.folderGlyph(s, x, y, { size: 15 }) },
        { label: "File", glyph: (s, x, y) => layout.fileGlyph(s, x, y, { size: 15 }) },
        { label: "Callout", glyph: (s, x, y) => layout.badge(s, x, y, 1, { size: 22, fontSize: 11 }) },
      ],
      { align: "right", fontSize: 12.5 },
    );

    expect(block.bounds.right).toBeCloseTo(400, 6);
    expect(block.bounds.height).toBeGreaterThanOrEqual(22);

    const labels = block.elements.filter((el) => el.type === "text" && ["Folder", "File", "Callout"].includes(String(el.text)));
    expect(labels).toHaveLength(3);
    // All labels share the exact same vertical center as the tallest glyph (badge 22px)
    const rowMidY = block.bounds.centerY;
    for (const labelEl of labels) {
      const labelMidY = Number(labelEl.y) + Number(labelEl.height) / 2;
      expect(labelMidY).toBeCloseTo(rowMidY, 4);
    }
    expect(Number(labels[0].x) + Number(labels[0].width)).toBeLessThan(Number(labels[1].x));
    expect(Number(labels[1].x) + Number(labels[1].width)).toBeLessThan(Number(labels[2].x));
  });

  it("supports left, center, and right anchoring both unframed and framed with frame z-ordered behind items", () => {
    const scene = new Scene({ seed: 23, now: SCENE_EPOCH });
    const items = [
      { label: "One", color: "#2563eb" },
      { label: "Two", color: "#0f766e" },
    ];

    const leftFramed = legend(scene, 50, 20, items, { align: "left", frame: true });
    expect(leftFramed.bounds.left).toBe(50);
    expect(leftFramed.bounds.top).toBe(20);
    expect(leftFramed.bindingTarget).toBe(leftFramed.elements[0]);
    expect(leftFramed.elements[0].type).toBe("rectangle");
    expect(leftFramed.elements[0].strokeColor).toBe("#cbd5e1");
    expect(leftFramed.elements[0].backgroundColor).toBe("#f8fafc");
    expect(scene.elements.indexOf(leftFramed.elements[0])).toBeLessThan(scene.elements.indexOf(leftFramed.elements[1]));

    const centerFramed = legend(scene, 300, 70, items, { align: "center", frame: { paddingX: 0, paddingY: 0, cornerRadius: 4 } });
    expect(centerFramed.bounds.centerX).toBeCloseTo(300, 6);
    expect(centerFramed.bounds.top).toBe(70);

    const rightFramed = legend(scene, 600, 120, items, {
      align: "right",
      frame: { color: "#94a3b8", backgroundColor: "#ffffff", paddingX: 16, paddingY: 10 },
    });
    expect(rightFramed.bounds.right).toBeCloseTo(600, 6);
    expect(rightFramed.bounds.top).toBe(120);

    // Custom glyphs inside a framed legend still sit in front of the frame rect
    const glyphFramed = legend(
      scene,
      600,
      180,
      [{ label: "Dir", glyph: (s, x, y) => layout.folderGlyph(s, x, y, { size: 16 }) }],
      { align: "right", frame: true },
    );
    const frameIdx = scene.elements.indexOf(glyphFramed.bindingTarget!);
    for (const el of glyphFramed.elements.slice(1)) {
      expect(scene.elements.indexOf(el)).toBeGreaterThan(frameIdx);
    }

    // Unframed left / center / right anchors match geometric bounds
    const uLeft = legend(scene, 50, 240, items, { align: "left" });
    const uCenter = legend(scene, 300, 270, items, { align: "center" });
    const uRight = legend(scene, 600, 300, items, { align: "right" });
    expect(uLeft.bounds.left).toBeCloseTo(50, 6);
    expect(uCenter.bounds.centerX).toBeCloseTo(300, 6);
    expect(uRight.bounds.right).toBeCloseTo(600, 6);
  });

  it("packs horizontal rows under maxWidth, isolates oversized items, aligns vertical columns, and respects thick strokes", () => {
    const scene = new Scene({ seed: 24, now: SCENE_EPOCH });
    const items = [
      { label: "Alpha", color: "#2563eb" },
      { label: "Beta", color: "#0f766e" },
      { label: "Gamma", color: "#d97706" },
      { label: "Delta", color: "#94a3b8" },
    ];

    const singleRow = legend(scene, 0, 0, items, { frame: true });
    // Exact fit on a single row
    const exactFit = legend(scene, 0, 50, items, { frame: true, maxWidth: singleRow.bounds.width });
    expect(exactFit.bounds.height).toBeCloseTo(singleRow.bounds.height, 6);

    // Narrower maxWidth wraps into multiple rows, shorter rows left-aligned inside content area
    const wrapped = legend(scene, 20, 110, items, { frame: true, maxWidth: singleRow.bounds.width * 0.65 });
    expect(wrapped.bounds.width).toBeLessThanOrEqual(singleRow.bounds.width * 0.65 + 1e-6);
    expect(wrapped.bounds.height).toBeGreaterThan(singleRow.bounds.height);
    const wrappedDots = wrapped.elements.filter((el) => el.type === "ellipse");
    const rowYs = [...new Set(wrappedDots.map((d) => Number(d.y)))];
    expect(rowYs.length).toBeGreaterThanOrEqual(2);
    // First marker of every row shares the exact same left X (frame.left + paddingX)
    for (const ry of rowYs) {
      const firstInRow = wrappedDots.filter((d) => Number(d.y) === ry).sort((a, b) => Number(a.x) - Number(b.x))[0];
      expect(Number(firstInRow.x)).toBeCloseTo(wrapped.bounds.left + 12, 6);
    }

    // Oversized single item gets its own row and expands outer width rather than clipping
    const oversized = legend(
      scene,
      20,
      200,
      [
        { label: "Short", color: "#2563eb" },
        { label: "Extremely long legend description that exceeds maxWidth", color: "#0f766e" },
      ],
      { frame: true, maxWidth: 100 },
    );
    const oversizedTexts = oversized.elements.filter((el) => el.type === "text");
    expect(Number(oversizedTexts[1].y)).toBeGreaterThan(Number(oversizedTexts[0].y));
    expect(oversized.bounds.width).toBeGreaterThan(100);
    expect(Number(oversizedTexts[1].x) + Number(oversizedTexts[1].width)).toBeLessThanOrEqual(oversized.bounds.right);

    // Vertical mode aligns all labels to a shared X column across mixed marker widths and ignores maxWidth
    const vertical = legend(
      scene,
      30,
      300,
      [
        { label: "Node", kind: "dot", color: "#2563eb" },
        { label: "Edge", kind: "line", color: "#0f766e" },
        { label: "Box", kind: "rect", color: "#d97706" },
      ],
      { direction: "vertical", maxWidth: 40, frame: true },
    );
    const vTexts = vertical.elements.filter((el) => el.type === "text");
    expect(vTexts).toHaveLength(3);
    expect(Number(vTexts[0].x)).toBe(Number(vTexts[1].x));
    expect(Number(vTexts[1].x)).toBe(Number(vTexts[2].x));
    expect(Number(vTexts[1].y)).toBeGreaterThan(Number(vTexts[0].y));
    expect(Number(vTexts[2].y)).toBeGreaterThan(Number(vTexts[1].y));

    // Thick strokes (48px) reserve symmetric half-stroke clearance on both sides in horizontal and vertical modes
    const thickHorizontal = legend(
      scene,
      30,
      420,
      [
        { label: "First", kind: "dot", color: "#2563eb" },
        { label: "Heavy trunk", kind: "line", color: "#0f172a", strokeWidth: 48 },
      ],
      { frame: { paddingX: 8, paddingY: 6 } },
    );
    expect(thickHorizontal.bounds.height).toBeGreaterThanOrEqual(48 + 12);
    const [thFrame, , thFirstLabel, thSeg, thSecondLabel] = thickHorizontal.elements;
    expect(thFrame.type).toBe("rectangle");
    expect(thSeg.type).toBe("line");
    // Painted left cap (x - 24) stays strictly right of First's label by itemGap (16)
    expect(Number(thSeg.x) - 24).toBeGreaterThanOrEqual(Number(thFirstLabel.x) + Number(thFirstLabel.width) + 16 - 1e-6);
    // Painted right cap (x + width + 24) stays strictly left of Heavy trunk's label by markerGap (6)
    expect(Number(thSecondLabel.x)).toBeGreaterThanOrEqual(Number(thSeg.x) + Number(thSeg.width) + 24 + 6 - 1e-6);

    const thickVertical = legend(
      scene,
      30,
      500,
      [
        { label: "Thin dot", kind: "dot", color: "#2563eb" },
        { label: "Thick dot", kind: "dot", color: "#0f172a", strokeWidth: 48 },
      ],
      { direction: "vertical", frame: { paddingX: 8, paddingY: 6 } },
    );
    const tvEllipses = thickVertical.elements.filter((el) => el.type === "ellipse");
    const tvTexts = thickVertical.elements.filter((el) => el.type === "text");
    expect(Number(tvEllipses[1].x) - 24).toBeGreaterThanOrEqual(thickVertical.bounds.left + 8 - 1e-6);
    expect(Number(tvTexts[1].x)).toBeGreaterThanOrEqual(Number(tvEllipses[1].x) + Number(tvEllipses[1].width) + 24 + 6 - 1e-6);

    // Fractional positive swatchSize preserves positive rectangular marker dimensions in SVG
    const tinySwatch = legend(
      scene,
      30,
      620,
      [{ label: "Tiny rect", kind: "rect", color: "#2563eb" }],
      { swatchSize: 0.25 },
    );
    expect(Number(tinySwatch.elements[0].width)).toBeGreaterThan(0);
    expect(Number(tinySwatch.elements[0].height)).toBeGreaterThan(0);
  });

  it("measures the emitted font family so wide Latin, Cyrillic, arrows, CJK, Nunito, Excalifont, Helvetica, and monospace stay single-line in SVG", () => {
    const cases: Array<{ name: string; sceneOpts: ConstructorParameters<typeof Scene>[0]; legendOpts: layout.LegendOptions; expectedFamily: number }> = [
      { name: "default scene (Excalifont)", sceneOpts: { seed: 31, now: SCENE_EPOCH }, legendOpts: { frame: true }, expectedFamily: EXCALIFONT },
      { name: "handwritten overrides family:2 to Excalifont", sceneOpts: { style: "handwritten", seed: 32, now: SCENE_EPOCH }, legendOpts: { family: 2, frame: true }, expectedFamily: EXCALIFONT },
      { name: "default scene explicit Helvetica family:2", sceneOpts: { seed: 33, now: SCENE_EPOCH }, legendOpts: { family: 2, frame: true }, expectedFamily: 2 },
      { name: "Nunito proportional family:6", sceneOpts: { seed: 38, now: SCENE_EPOCH }, legendOpts: { family: 6, frame: true }, expectedFamily: 6 },
      { name: "t3-html target Helvetica", sceneOpts: { target: "t3-html", seed: 34, now: SCENE_EPOCH }, legendOpts: { frame: true }, expectedFamily: 2 },
      { name: "monospace family:3", sceneOpts: { style: "handwritten", seed: 35, now: SCENE_EPOCH }, legendOpts: { family: MONOSPACE, frame: true }, expectedFamily: MONOSPACE },
      { name: "bold title labelTextRole", sceneOpts: { target: "t3-html", seed: 36, now: SCENE_EPOCH }, legendOpts: { labelTextRole: "title", frame: true }, expectedFamily: 2 },
    ];

    const labels = [
      "WWWWWWWWWW",
      "Поток / гейт",
      "PASS → Engine ↘",
      "ЖШЩЫ ФЭЮЯ",
      "漢字漢字漢字漢字漢字",
      "Indeterminate / Human gate",
    ];

    for (const c of cases) {
      const scene = new Scene(c.sceneOpts);
      const block = legend(
        scene,
        24,
        24,
        labels.map((label, idx) => ({
          label,
          color: ["#2563eb", "#0f766e", "#d97706", "#94a3b8", "#7c3aed", "#dc2626"][idx],
        })),
        c.legendOpts,
      );

      const textEls = block.elements.filter((el) => el.type === "text");
      expect(textEls, c.name).toHaveLength(labels.length);
      for (const el of textEls) {
        expect(el.fontFamily, c.name).toBe(c.expectedFamily);
      }

      if (c.expectedFamily === 6) {
        // Nunito W advance exceeds Helvetica (needs >= 133px in Chromium at 12px)
        expect(Number(textEls[0].width)).toBeGreaterThanOrEqual(133);
      }
      if (c.expectedFamily === MONOSPACE) {
        // Wide CJK fallback glyphs in Cascadia (needs >= 120px in Chromium at 12px)
        expect(Number(textEls[4].width)).toBeGreaterThanOrEqual(120);
      }

      const { artifact, diagnostics } = scene.renderHtml({ title: c.name, theme: "t3-adaptive" });
      expect(diagnostics, c.name).toEqual([]);
      const spans = textTspanCounts(artifact.pages[0].svg);
      expect(spans, c.name).toHaveLength(labels.length);
      for (const entry of spans) {
        expect(entry.tspans, `${c.name}: "${entry.text}" wrapped unexpectedly`).toBe(1);
      }
    }

    // Explicit metrics override is honored deterministically even when family is monospace
    const s = new Scene({ seed: 37, now: SCENE_EPOCH });
    const wideHandwritten = legend(s, 0, 0, [{ label: "WWWWWWWWWW", color: "#2563eb" }], { metrics: "handwritten" });
    const narrowApprox = legend(s, 0, 40, [{ label: "WWWWWWWWWW", color: "#2563eb" }], { metrics: "approximate" });
    expect(wideHandwritten.bounds.width).toBeGreaterThan(narrowApprox.bounds.width);

    const monoAsHelvetica = legend(s, 0, 80, [{ label: "WWWWWWWWWW", color: "#2563eb" }], { family: MONOSPACE, metrics: "helvetica" });
    const monoAsApprox = legend(s, 0, 120, [{ label: "WWWWWWWWWW", color: "#2563eb" }], { family: MONOSPACE, metrics: "approximate" });
    expect(monoAsHelvetica.bounds.width).toBeGreaterThan(monoAsApprox.bounds.width);
  });

  it("attaches WeakMap semantic roles for t3-adaptive SVG without altering serialized Excalidraw JSON", () => {
    const scene = new Scene({ target: "t3-html", seed: 41, now: SCENE_EPOCH });
    const block = legend(
      scene,
      16,
      16,
      [
        { label: "Added", color: "added", kind: "dot" },
        { label: "Hollow Risk", color: "risk", backgroundColor: "transparent", kind: "dot" },
        { label: "Changed Box", backgroundColor: "changed", kind: "rect" },
        { label: "Removed Edge", role: "removed", kind: "dashed" },
      ],
      { frame: { role: "note" } },
    );

    const [frameRect, dot1, lbl1, dot2, lbl2, rect3, lbl3, dash4, lbl4] = block.elements;
    expect(getElementMeta(frameRect)).toEqual({ role: "note" });
    expect(getElementMeta(dot1)).toEqual({ role: "added" });
    expect(getElementMeta(dot2)).toEqual({ role: "risk" });
    expect(getElementMeta(rect3)).toEqual({ role: "changed" });
    expect(getElementMeta(dash4)).toEqual({ role: "removed" });
    for (const lbl of [lbl1, lbl2, lbl3, lbl4]) {
      expect(getElementMeta(lbl)).toEqual({ role: "note", textRole: "note" });
    }

    const { artifact, diagnostics } = scene.renderHtml({ title: "Legend Roles", theme: "t3-adaptive" });
    expect(diagnostics).toEqual([]);
    const svg = artifact.pages[0].svg;

    // Filled semantic dot uses full-strength stroke + 10% adaptive fill tint
    expect(svg).toMatch(/data-locus-role="added"[^>]*><ellipse[^>]*fill="color-mix\(in oklab, var\(--ld-success\) 10%, var\(--ld-card\)\)" stroke="var\(--ld-success\)"/);
    // Transparent fill stays transparent
    expect(svg).toMatch(/data-locus-role="risk"[^>]*><ellipse[^>]*fill="transparent" stroke="var\(--ld-warning\)"/);
    // Dashed line carries stroke-dasharray and semantic stroke
    expect(svg).toMatch(/data-locus-role="removed"[^>]*><path[^>]*stroke="var\(--ld-destructive\)"[^>]*stroke-dasharray="/);

    // Explicit hex labelColor clears the default "note" role unless labelRole is explicitly set
    const explicitScene = new Scene({ target: "t3-html", seed: 42, now: SCENE_EPOCH });
    const explicitBlock = legend(explicitScene, 0, 0, [{ label: "Custom", color: "#2563eb" }], { labelColor: "#111827" });
    expect(getElementMeta(explicitBlock.elements[1])).toEqual({ textRole: "note" });

    // WeakMap role metadata never mutates serialized Excalidraw JSON when colors match
    const withoutMeta = new Scene({ target: "t3-html", seed: 43, now: SCENE_EPOCH });
    legend(
      withoutMeta,
      10,
      10,
      [{ label: "Stable", color: "#087f3f", kind: "dot" }],
      { labelColor: "#475569", frame: { color: "#cbd5e1", backgroundColor: "#f8fafc" } },
    );

    const withMeta = new Scene({ target: "t3-html", seed: 43, now: SCENE_EPOCH });
    legend(
      withMeta,
      10,
      10,
      [{ label: "Stable", color: "#087f3f", role: "added", kind: "dot" }],
      { labelColor: "#475569", labelRole: "note", frame: { color: "#cbd5e1", backgroundColor: "#f8fafc", role: "note" } },
    );

    expect(withMeta.toJson()).toBe(withoutMeta.toJson());
  });

  it("validates declarative inputs before calling any glyph callback and cleans up elements when a callback fails", () => {
    const scene = new Scene({ seed: 51, now: SCENE_EPOCH });
    const existing = scene.rect(0, 0, 20, 20);
    const existingBlock = new PlacedBlock([existing], boundsFor([existing]));
    const countBefore = scene.elements.length;

    // Declarative failure on item 1 must prevent item 0's glyph callback from executing at all
    const glyphSpy = vi.fn((s: Scene, x: number, y: number) => layout.folderGlyph(s, x, y));
    expect(() =>
      legend(scene, 0, 0, [
        { label: "First", glyph: glyphSpy },
        { label: "Bad\nMultiline", color: "#2563eb" },
      ]),
    ).toThrow(/single line/);
    expect(glyphSpy).not.toHaveBeenCalled();
    expect(scene.elements).toHaveLength(countBefore);

    // Other declarative validation errors
    expect(() => legend(scene, Number.NaN, 0, [{ label: "A" }])).toThrow(/finite numeric 'x'/);
    expect(() => legend(scene, 0, Number.POSITIVE_INFINITY, [{ label: "A" }])).toThrow(/finite numeric 'y'/);
    expect(() => legend(scene, 0, 0, [])).toThrow(/non-empty/);
    expect(() => legend(scene, 0, 0, [{ label: "   " }])).toThrow(/non-empty string 'label'/);
    expect(() => legend(scene, 0, 0, [{ label: "A", kind: "star" as "dot" }])).toThrow(/kind/);
    expect(() => legend(scene, 0, 0, [{ label: "A", strokeWidth: 0 }])).toThrow(/strokeWidth/);
    expect(() => legend(scene, 0, 0, [{ label: "A" }], { align: "top" as "left" })).toThrow(/align/);
    expect(() => legend(scene, 0, 0, [{ label: "A" }], { direction: "grid" as "horizontal" })).toThrow(/direction/);
    expect(() => legend(scene, 0, 0, [{ label: "A" }], { maxWidth: 0 })).toThrow(/maxWidth/);
    expect(() => legend(scene, 0, 0, [{ label: "A" }], { frame: { paddingX: -1 } })).toThrow(/paddingX/);
    expect(scene.elements).toHaveLength(countBefore);

    // Callback that appends elements then throws propagates the error and rolls back appended elements
    expect(() =>
      legend(scene, 0, 0, [
        { label: "OK", glyph: (s, x, y) => layout.folderGlyph(s, x, y) },
        {
          label: "Boom",
          glyph: (s, x, y) => {
            s.rect(x, y, 12, 12);
            throw new Error("boom inside glyph");
          },
        },
      ]),
    ).toThrow(/boom inside glyph/);
    expect(scene.elements).toHaveLength(countBefore);

    // Callback returning a pre-existing block is rejected and rolls back
    expect(() =>
      legend(scene, 0, 0, [
        { label: "Reused", glyph: () => existingBlock },
      ]),
    ).toThrow(/fresh elements/);
    expect(scene.elements).toHaveLength(countBefore);

    // Callback returning only a subset of appended elements is rejected and rolls back
    expect(() =>
      legend(scene, 0, 0, [
        {
          label: "Partial",
          glyph: (s, x, y) => {
            const a = s.rect(x, y, 10, 10);
            s.ellipse(x + 2, y + 2, 4, 4);
            return new PlacedBlock([a], boundsFor([a]));
          },
        },
      ]),
    ).toThrow(/exactly the elements/);
    expect(scene.elements).toEqual([existing]);

    // Callback that mutates existing scene element order (e.g. reverse) is rejected and restores original list
    expect(() =>
      legend(scene, 0, 0, [
        {
          label: "Reordered",
          glyph: (s, x, y) => {
            const a = s.rect(x, y, 10, 10);
            s.elements.reverse();
            return new PlacedBlock([a], boundsFor([a]));
          },
        },
      ]),
    ).toThrow(/without modifying existing/);
    expect(scene.elements).toEqual([existing]);

    // Callback returning duplicate element references is rejected and restores original list
    expect(() =>
      legend(scene, 0, 0, [
        {
          label: "Dup",
          glyph: (s, x, y) => {
            const a = s.rect(x, y, 10, 10);
            return new PlacedBlock([a, a], boundsFor([a]));
          },
        },
      ]),
    ).toThrow(/duplicate element references/);
    expect(scene.elements).toEqual([existing]);
  });

  it("keeps wbsTree status legend collision-free on narrow one-column trees including root secondary edges", () => {
    const scene = new Scene({ style: "handwritten", seed: 61, now: SCENE_EPOCH });
    const diagram = layout.wbsTree(
      scene,
      {
        root: {
          id: "root",
          title: "Single stream",
          children: [
            {
              id: "col",
              title: "Tasks",
              children: [
                { id: "t1", title: "Done item", status: "done" },
                { id: "t2", title: "Active item", status: "active" },
                { id: "t3", title: "Queued item", status: "queued" },
              ],
            },
          ],
        },
      },
      { x: 24, y: 24 },
    );

    const rootBounds = diagram.nodes.root.bounds;
    const legendLabels = scene.elements.filter(
      (el) => el.type === "text" && ["Done", "In progress", "Queued"].includes(String(el.text)),
    );
    expect(legendLabels.map((el) => el.text)).toEqual(["Done", "In progress", "Queued"]);
    // Every legend element sits strictly to the right of the root node (zero collision)
    const legendGroupId = (legendLabels[0].groupIds as string[])[0];
    const legendEls = scene.elements.filter((el) => (el.groupIds as string[])?.includes(legendGroupId));
    const legendBounds = boundsFor(legendEls);
    expect(legendBounds.left).toBeGreaterThanOrEqual(rootBounds.right + 16 - 1e-6);
    expect(legendBounds.right).toBeLessThanOrEqual(diagram.bounds.right + 1e-6);

    // Narrow 1-column WBS with a secondary edge exiting from root must not intersect the legend
    const secScene = new Scene({ style: "handwritten", seed: 63, now: SCENE_EPOCH });
    const secDiagram = layout.wbsTree(
      secScene,
      {
        root: {
          id: "root",
          title: "Single stream",
          children: [
            {
              id: "col",
              title: "Tasks",
              children: [{ id: "t1", title: "Done item", status: "done" }],
            },
          ],
        },
        secondaryEdges: [{ from: "root", to: "t1", label: "handoff" }],
      },
      { x: 24, y: 24, columnWidth: 180 },
    );
    const secLegendLabel = secScene.elements.find((el) => el.type === "text" && el.text === "Done")!;
    const secLegendGroup = (secLegendLabel.groupIds as string[])[0];
    const secLegendBounds = boundsFor(
      secScene.elements.filter((el) => (el.groupIds as string[])?.includes(secLegendGroup)),
    );
    expect(secDiagram.secondaryEdges).toHaveLength(1);
    const arrow = secDiagram.secondaryEdges[0].arrow;
    const arrowPts = (arrow.points as Array<[number, number]>).map(
      ([px, py]) => [Number(arrow.x) + px, Number(arrow.y) + py] as [number, number],
    );
    expect(polylineIntersectsBounds(arrowPts, secLegendBounds)).toBe(false);

    // showLegend: false suppresses the legend completely
    const noLegendScene = new Scene({ style: "handwritten", seed: 62, now: SCENE_EPOCH });
    layout.wbsTree(
      noLegendScene,
      {
        root: {
          id: "root",
          title: "Single stream",
          children: [{ id: "col", title: "Tasks", children: [{ id: "t1", title: "Done item", status: "done" }] }],
        },
      },
      { x: 24, y: 24, showLegend: false },
    );
    expect(noLegendScene.elements.some((el) => el.type === "text" && el.text === "Done")).toBe(false);
  });
});
