import { describe, expect, it } from "vitest";
import {
  MONOSPACE,
  Scene,
  divider,
  insetPanel,
  keyValueRow,
  layout,
  segmentBar,
} from "../../src/index.js";
import { getElementMeta } from "../../src/authoring/htmlMeta.js";

describe("analytical card primitives (divider, insetPanel, keyValueRow, segmentBar)", () => {
  it("exports all four primitives from both root and layout namespace", () => {
    expect(layout.divider).toBe(divider);
    expect(layout.insetPanel).toBe(insetPanel);
    expect(layout.keyValueRow).toBe(keyValueRow);
    expect(layout.segmentBar).toBe(segmentBar);
  });

  it("divider draws a crisp horizontal rule with exact bounds, role metadata, and validation", () => {
    const scene = new Scene({ target: "t3-html", seed: 11 });
    const neutral = divider(scene, 20, 48, 300);
    expect(neutral.elements).toHaveLength(1);
    const line = neutral.elements[0];
    expect(line.type).toBe("line");
    expect(line.strokeColor).toBe("#cbd5e1");
    expect(line.strokeWidth).toBe(1);
    expect(line.roughness).toBe(0);
    expect(line.roundness).toBeNull();
    expect(neutral.bounds.left).toBe(20);
    expect(neutral.bounds.top).toBe(48);
    expect(neutral.bounds.width).toBe(300);
    expect(neutral.bounds.height).toBe(0);
    expect(getElementMeta(line)).toBeUndefined();

    const accented = divider(scene, 20, 64, 240, {
      color: "risk",
      dashed: true,
      strokeWidth: 1.5,
      opacity: 75,
    });
    const accentedLine = accented.elements[0];
    expect(accentedLine.strokeStyle).toBe("dashed");
    expect(accentedLine.strokeWidth).toBe(1.5);
    expect(accentedLine.opacity).toBe(75);
    expect(getElementMeta(accentedLine)?.role).toBe("risk");

    const countBefore = scene.elements.length;
    expect(() => divider(scene, Number.NaN, 0, 100)).toThrow(/finite numeric 'x'/);
    expect(() => divider(scene, 0, 0, 0)).toThrow(/finite positive 'width'/);
    expect(() => divider(scene, 0, 0, 100, { strokeWidth: 0 })).toThrow(/strokeWidth/);
    expect(() => divider(scene, 0, 0, 100, { opacity: 120 })).toThrow(/opacity/);
    expect(() => divider(scene, 0, 0, 100, { roughness: -1 })).toThrow(/roughness/);
    expect(scene.elements).toHaveLength(countBefore);
  });

  it("insetPanel draws a bindable tinted inner box, validates title dimensions before mutating scene, and keeps bounds exact", () => {
    const scene = new Scene({ target: "t3-html", seed: 12 });
    const bare = insetPanel(scene, 10, 20, 240, 80);
    expect(bare.elements).toHaveLength(1);
    expect(bare.bindingTarget).toBe(bare.elements[0]);
    expect(bare.bounds.left).toBe(10);
    expect(bare.bounds.top).toBe(20);
    expect(bare.bounds.width).toBe(240);
    expect(bare.bounds.height).toBe(80);
    expect(bare.elements[0].backgroundColor).toBe("#f1f5f9");
    expect(bare.elements[0].strokeColor).toBe("#cbd5e1");

    const titled = insetPanel(scene, 10, 120, 240, 90, {
      title: "MODEL & METRIC",
      role: "added",
      cornerRadius: 8,
    });
    expect(titled.elements).toHaveLength(2);
    const [rect, titleEl] = titled.elements;
    expect(titled.bindingTarget).toBe(rect);
    expect(getElementMeta(rect)?.role).toBe("added");
    expect(getElementMeta(titleEl)?.role).toBe("added");
    expect(getElementMeta(titleEl)?.textRole).toBe("title");
    expect(Number(titleEl.x)).toBeGreaterThanOrEqual(Number(rect.x));
    expect(Number(titleEl.x) + Number(titleEl.width)).toBeLessThanOrEqual(Number(rect.x) + Number(rect.width));
    expect(Number(titleEl.y) + Number(titleEl.height)).toBeLessThanOrEqual(Number(rect.y) + Number(rect.height));
    const sharedGroup = (rect.groupIds as string[])[0];
    expect(sharedGroup).toBeTruthy();
    expect(titleEl.groupIds).toContain(sharedGroup);

    // Invalid dimensions must throw WITHOUT leaving stray rectangles in the scene
    const countBefore = scene.elements.length;
    expect(() => insetPanel(scene, 0, 0, -10, 50)).toThrow(/width/);
    expect(() => insetPanel(scene, 0, 0, 100, 0)).toThrow(/height/);
    expect(() => insetPanel(scene, 0, 0, 16, 40, { title: "Too narrow", paddingX: 10 })).toThrow(/too narrow/);
    expect(() => insetPanel(scene, 0, 0, 100, 10, { title: "Too short" })).toThrow(/too short/);
    expect(() => insetPanel(scene, 0, 0, 100, 11.9, { title: "Sub-pixel short", titleSize: 10, paddingY: 0 })).toThrow(/too short/);
    expect(() => insetPanel(scene, 0, 0, 22, 40, { title: "WWWW", paddingX: 10 })).toThrow(/too narrow/);
    expect(scene.elements).toHaveLength(countBefore);
  });

  it("keyValueRow aligns columns, preserves monospace values, rejects impossible narrow columns without mutating scene", () => {
    const scene = new Scene({ style: "handwritten", seed: 13 });
    const row = keyValueRow(scene, 16, 40, 320, "Formula", "Q = c11 + γ · breadth_1600", {
      labelWidth: 88,
      gap: 12,
      monospace: true,
      role: "added",
    });

    expect(row.elements).toHaveLength(2);
    const [labelEl, valueEl] = row.elements;
    expect(labelEl.type).toBe("text");
    expect(valueEl.type).toBe("text");
    expect(Number(labelEl.x)).toBe(16);
    expect(Number(labelEl.width)).toBe(88);
    expect(Number(valueEl.x)).toBe(116);
    expect(Number(valueEl.width)).toBe(220);
    expect(valueEl.fontFamily).toBe(MONOSPACE);
    expect(getElementMeta(labelEl)).toEqual({ role: "note", textRole: "note" });
    expect(getElementMeta(valueEl)).toEqual({ role: "added", textRole: "code" });
    expect(row.bounds.left).toBe(16);
    expect(row.bounds.right).toBe(336);

    // Right-aligned metric row keeps both columns strictly inside width with zero overlap
    const metricRow = keyValueRow(scene, 16, row.bounds.bottom + 8, 190, "ΔRMSE vs base", "-1.84%", {
      monospace: true,
      valueAlign: "right",
    });
    const [mLabel, mValue] = metricRow.elements;
    expect(mValue.textAlign).toBe("right");
    expect(Number(mLabel.x) + Number(mLabel.width)).toBeLessThan(Number(mValue.x));
    expect(Number(mValue.x) + Number(mValue.width)).toBe(206);
    expect(getElementMeta(mValue)).toEqual({ role: "default", textRole: "code" });

    const countBefore = scene.elements.length;
    expect(() => keyValueRow(scene, 0, 0, 100, "K", "V", { labelWidth: 95, gap: 10 })).toThrow(/must be less than width/);
    expect(() => keyValueRow(scene, 0, 0, 20, "W", "V", { labelWidth: 1, gap: 0 })).toThrow(/too narrow/);
    expect(() => keyValueRow(scene, 0, 0, 20, "K", "W", { labelWidth: 18, gap: 0 })).toThrow(/too narrow/);
    expect(() => keyValueRow(scene, 0, 0, 100, "K", "V", { valueAlign: "center" as "left" })).toThrow(/valueAlign/);
    expect(scene.elements).toHaveLength(countBefore);
  });

  it("segmentBar draws filled and empty segments with optional inline label strictly within width", () => {
    const scene = new Scene({ target: "t3-html", seed: 14 });
    const bar = segmentBar(scene, 24, 80, 220, 3, 4, {
      role: "added",
      label: "3/4 blocks",
    });

    // 4 segment rects + 1 label text
    expect(bar.elements).toHaveLength(5);
    const rects = bar.elements.filter((el) => el.type === "rectangle");
    const texts = bar.elements.filter((el) => el.type === "text");
    expect(rects).toHaveLength(4);
    expect(texts).toHaveLength(1);

    // First 3 filled with role "added", 4th empty with role "note" and transparent fill
    for (let i = 0; i < 3; i += 1) {
      expect(getElementMeta(rects[i])?.role).toBe("added");
      expect(rects[i].backgroundColor).not.toBe("transparent");
    }
    expect(getElementMeta(rects[3])?.role).toBe("note");
    expect(rects[3].backgroundColor).toBe("transparent");
    expect(rects[3].opacity).toBe(60);

    // Strictly ordered left-to-right with zero overlap and strictly inside [24, 244]
    for (let i = 1; i < rects.length; i += 1) {
      expect(Number(rects[i].x)).toBeGreaterThan(Number(rects[i - 1].x) + Number(rects[i - 1].width));
    }
    expect(Number(rects[0].x)).toBe(24);
    expect(Number(texts[0].x)).toBeGreaterThan(Number(rects[3].x) + Number(rects[3].width));
    expect(Number(texts[0].x) + Number(texts[0].width)).toBe(244);
    expect(texts[0].fontFamily).toBe(MONOSPACE);
    expect(getElementMeta(texts[0])?.textRole).toBe("code");

    // Left-positioned label also stays strictly inside width
    const leftLabelBar = segmentBar(scene, 24, 110, 200, 0, 4, {
      label: "0/4",
      labelPosition: "left",
      role: "removed",
    });
    expect(leftLabelBar.bounds.left).toBe(24);
    expect(leftLabelBar.bounds.right).toBe(224);

    // Validation errors leave scene unmutated
    const countBefore = scene.elements.length;
    expect(() => segmentBar(scene, 0, 0, 100, 5, 4)).toThrow(/filled/);
    expect(() => segmentBar(scene, 0, 0, 100, -1, 4)).toThrow(/filled/);
    expect(() => segmentBar(scene, 0, 0, 100, 1.5, 4)).toThrow(/filled/);
    expect(() => segmentBar(scene, 0, 0, 100, 0, 0)).toThrow(/total/);
    expect(() => segmentBar(scene, 0, 0, 40, 2, 4, { label: "very long label text" })).toThrow(/too narrow/);
    expect(scene.elements).toHaveLength(countBefore);
  });

  it("child element roles override parent binding role in t3-adaptive SVG without altering serialized Excalidraw JSON", () => {
    // 1. Verify element.meta.role precedence over parent binding.role ("removed")
    const scene = new Scene({ target: "t3-html", seed: 15, now: 0 });
    const frame = scene.rect(0, 0, 320, 150, { color: "#d92027", backgroundColor: "#ffffff" });
    const rule = divider(scene, 12, 24, 296, { role: "note" });
    const kv = keyValueRow(scene, 12, 36, 296, "Delta", "-1.84%", {
      monospace: true,
      valueAlign: "right",
      labelRole: "note",
      valueRole: "added",
    });
    const bar = segmentBar(scene, 12, 72, 296, 3, 4, { role: "added", label: "3/4" });

    scene
      .group([frame, ...rule.elements, ...kv.elements, ...bar.elements])
      .withBindingTarget(frame)
      .withSemanticId({ kind: "node", id: "bound-card", title: "Bound Card", role: "removed" });

    const { artifact, diagnostics } = scene.renderHtml({ title: "Role Precedence", theme: "t3-adaptive" });
    expect(diagnostics).toEqual([]);
    const svg = artifact.pages[0].svg;

    // Parent frame keeps "removed" (destructive), while the specific child "-1.84%" keeps "added" (success)
    expect(svg).toMatch(/data-locus-role="removed"[^>]*><rect[^>]*stroke="var\(--ld-destructive\)"/);
    expect(svg).toMatch(/data-locus-role="added"[^>]*><text[^>]*data-locus-text-role="code"[^>]*fill="color-mix\(in oklab, var\(--ld-success\) 55%, var\(--ld-fg\)\)"[^>]*><tspan[^>]*>-1\.84%<\/tspan>/);
    expect(svg).toMatch(/data-locus-role="note"[^>]*><text[^>]*fill="var\(--ld-muted-fg\)"[^>]*><tspan[^>]*>Delta<\/tspan>/);
    // Empty 4th segment stays transparent fill + muted stroke instead of inheriting parent "removed"
    expect(svg).toMatch(/data-locus-role="note"[^>]*opacity="0\.6"><rect[^>]*fill="transparent" stroke="var\(--ld-muted-fg\)"/);

    // 2. Verify WeakMap HTML metadata never alters serialized .excalidraw JSON when explicit colors are identical
    const withoutMeta = new Scene({ target: "t3-html", seed: 99, now: 0 });
    divider(withoutMeta, 10, 20, 200, { color: "#087f3f" });
    insetPanel(withoutMeta, 10, 30, 200, 60, { color: "#087f3f", backgroundColor: "#f1f5f9", title: "BOX", titleColor: "#475569" });
    withoutMeta.text(10, 100, "Fixed hex text", { size: 12, color: "#0f172a" });

    const withMeta = new Scene({ target: "t3-html", seed: 99, now: 0 });
    divider(withMeta, 10, 20, 200, { color: "#087f3f", role: "added" });
    insetPanel(withMeta, 10, 30, 200, 60, {
      color: "#087f3f",
      backgroundColor: "#f1f5f9",
      role: "added",
      title: "BOX",
      titleColor: "#475569",
      titleRole: "note",
      titleTextRole: "title",
    });
    withMeta.text(10, 100, "Fixed hex text", { size: 12, color: "#0f172a", role: "default", textRole: "body" });

    expect(withMeta.toJson()).toBe(withoutMeta.toJson());
  });
});
