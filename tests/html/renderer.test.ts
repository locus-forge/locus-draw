import { describe, expect, it } from "vitest";
import { AssetRegistry } from "../../src/assets/registry.js";
import { Scene } from "../../src/authoring/scene.js";
import { buildDiagramSpec, layout, nodeCard } from "../../src/index.js";
import { resolveHtmlColor } from "../../src/html/color.js";
import { toHtmlDocument, type RenderHtmlOptions } from "../../src/html/index.js";

function page(scene: Scene, options: RenderHtmlOptions = {}) {
  const result = scene.renderHtml({ padding: 0, ...options });
  expect(result.diagnostics).toEqual([]);
  return result.artifact.pages[0];
}

describe("SVG primitives and painted extents", () => {
  it.each([
    ["rect", "<rect", 'width="40"'],
    ["ellipse", "<ellipse", 'ry="10"'],
    ["diamond", "<polygon", 'points="-10 -20 10 -10 -10 0 -30 -10"'],
  ] as const)("includes the outer stroke of a negative-coordinate %s", (type, tag, geometry) => {
    const scene = new Scene({ target: "t3-html" });
    scene[type](-30, -20, 40, 20, { strokeWidth: 4 });
    const { svg, viewBox } = page(scene);
    expect(svg).toContain(tag);
    expect(svg).toContain(geometry);
    expect(viewBox).toEqual([-32, -22, 44, 24]);
  });

  it.each([
    ["left", "top", "start", -100, -41],
    ["center", "middle", "middle", -60, -23],
    ["right", "bottom", "end", -20, -5],
  ] as const)("positions and rotates multiline text aligned %s/%s", (align, valign, anchor, x, y) => {
    const scene = new Scene({ target: "t3-html" });
    const label = scene.text(-100, -50, "First\nLast", { width: 80, size: 10, lineHeight: 1.2, align, valign });
    label.height = 60;
    const flat = page(scene);
    expect(flat.svg).toContain(`text-anchor="${anchor}"`);
    expect(flat.svg).toContain(`x="${x}" y="${y}"`);
    expect(flat.svg).toContain(`<tspan x="${x}" dy="12">Last</tspan>`);
    label.angle = Math.PI / 2;
    const rotated = page(scene);
    expect(rotated.svg).toContain('rotate(90 -60 -20)');
    const [left, top, width, height] = flat.viewBox;
    const expected = [-60 - (top + height + 20), -20 + (left + 60), height, width];
    expected.forEach((value, i) => expect(rotated.viewBox[i]).toBeCloseTo(value, 8));
  });

  it("draws a polyline through every vertex and a dashed spline through its waypoints", () => {
    const scene = new Scene();
    scene.line([[-20, -10], [0, 5], [40, 0]]);
    scene.arrow([[0, 0], [30, 40], [80, -10]], { dashed: true, roundness: { type: 2 } });
    const { svg } = page(scene);
    expect(svg).toContain('d="M-20 -10L0 5L40 0"');
    expect(svg).toMatch(/d="M0 0C[^"]+30 40C[^"]+80 -10"/);
    expect(svg).toContain('stroke-dasharray="8 6"');
  });

  it("fills closed line polygons in both clean and sketch themes while keeping open, degenerate, and arrow lines unfilled", () => {
    const scene = new Scene();
    const polygon = scene.line([[0, 0], [30, 0], [30, 20], [0, 20], [0, 0]], { color: "#17375B", strokeWidth: 1.4 });
    polygon.backgroundColor = "#FFF7E6";
    polygon.roughness = 0;
    const open = scene.line([[40, 0], [60, 10], [80, 0]], { color: "#17375B" });
    open.backgroundColor = "#FFF7E6";
    const degenerate = scene.line([[90, 0], [90, 0], [110, 0], [90, 0]], { color: "#17375B" });
    degenerate.backgroundColor = "#FFF7E6";
    const arrow = scene.arrow([[0, 30], [30, 30], [30, 50], [0, 30]], { color: "#17375B" });
    arrow.backgroundColor = "#FFF7E6";

    const cleanSvg = page(scene, { theme: "editorial", autoBindings: false }).svg;
    expect(cleanSvg).toMatch(/d="M0 0L30 0L30 20L0 20Z"[^>]*fill="(?!none)[^"]+"/);
    expect(cleanSvg).toMatch(/d="M40 0L60 10L80 0"[^>]*fill="none"/);
    expect(cleanSvg).toMatch(/d="M90 0L110 0L90 0"[^>]*fill="none"/);
    expect(cleanSvg).toMatch(/d="M0 30L30 30L30 50L0 30"[^>]*fill="none"/);

    polygon.roughness = 1;
    polygon.fillStyle = "hachure";
    const sketchSvg = page(scene, { theme: "sketch", autoBindings: false }).svg;
    expect(sketchSvg).toMatch(/<path[^>]*stroke="(?!none)[^"]+"[^>]*fill="none"/);
    expect(sketchSvg).not.toContain("C0 0 0 0 0 0");

    // Transparent stroke with visible fill still renders the closed polygon and skips invisible arrowheads.
    const fillOnly = new Scene();
    const shape = fillOnly.line([[0, 0], [30, 0], [30, 20], [0, 20], [0, 0]], { color: "transparent", strokeWidth: 1 });
    shape.backgroundColor = "#17375B";
    shape.roughness = 0;
    shape.endArrowhead = "arrow";
    const fillOnlyPage = page(fillOnly, { theme: "editorial", autoBindings: false });
    expect(fillOnlyPage.svg).toMatch(/d="M0 0L30 0L30 20L0 20Z"[^>]*stroke="none"[^>]*fill="(?!none)[^"]+"/);
    expect(fillOnlyPage.viewBox).toEqual([0, 0, 30, 20]);
  });

  it("includes a rounded connector extremum between equal-height waypoints", () => {
    const scene = new Scene();
    scene.arrow([[-60, 0], [-40, -40], [-20, -40], [0, 0]], {
      roundness: { type: 2 }, strokeWidth: 4, endArrowhead: null,
    });
    // The two middle knots have opposite tangents. The cubic reaches -45 halfway across.
    expect(page(scene).viewBox).toEqual([-62, -47, 64, 49]);
  });

  it.each([["arrow", "triangle"], ["triangle", "arrow"]] as const)(
    "includes both the %s start and %s end in straight-arrow painted bounds", (startArrowhead, endArrowhead) => {
      const scene = new Scene();
      scene.arrow([[-80, -10], [20, -10]], { startArrowhead, endArrowhead, strokeWidth: 4 });
      const { svg, viewBox } = page(scene);
      expect(svg.match(/<path\b/g)).toHaveLength(3);
      expect(svg).toContain('d="M-80 -10L20 -10"');
      expect(svg).toMatch(/d="[^"]+Z"/);
      const radius = Math.max(25 * Math.sin(Math.PI / 9), 15 * Math.sin(25 * Math.PI / 180)) + 2;
      [-82, -10 - radius, 104, 2 * radius].forEach((v, i) => expect(viewBox[i]).toBeCloseTo(v, 8));
    });

  it("reuses a tinted symbol and preserves multicolor SVG and raster image data", () => {
    const scene = new Scene({ target: "t3-html" });
    const mono = Buffer.from('<svg viewBox="0 0 8 8"><circle cx="4" cy="4" r="3" fill="currentColor"/></svg>');
    const color = Buffer.from('<svg viewBox="0 0 8 8"><path d="M0 0L8 8" stroke="red" fill="blue"/></svg>');
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGMQMgkDAAD4AJ3MaiF4AAAAAElFTkSuQmCC", "base64");
    for (const [i, role] of (["added", "risk"] as const).entries()) {
      const image = scene.embedImageData(mono, i * 12, 0, 8, 8);
      scene.group([image]).withSemanticId({ kind: "node", id: role, role });
    }
    scene.embedImageData(color, 24, 0, 8, 8);
    scene.embedImageData(png, 36, 0, 8, 8);
    const { svg } = page(scene);
    expect(svg.match(/<symbol\b/g)).toHaveLength(1);
    expect(svg.match(/<use\b/g)).toHaveLength(2);
    expect(svg).toContain('color="var(--ld-success)"');
    expect(svg).toContain('color="var(--ld-warning)"');
    const data = /href="data:image\/svg\+xml;base64,([^"]+)"/.exec(svg);
    expect(Buffer.from(data![1], "base64").toString()).toContain('stroke="red" fill="blue"');
    expect(svg).toContain(`href="data:image/png;base64,${png.toString("base64")}"`);
  });
});

describe("allocated text and embedded SVG", () => {
  it("wraps a width-allocated label within the space its author reserved", () => {
    const scene = new Scene({ target: "t3-html" });
    scene.text(0, 0, "Reserve your seat before checkout", { width: 76, size: 16 });
    const { svg, width } = page(scene);
    expect(svg.match(/<tspan\b/g)!.length).toBeGreaterThan(1);
    expect(width).toBeLessThanOrEqual(76);
  });

  it("computes readability from visible text", () => {
    const scene = new Scene();
    scene.text(0, 0, "Visible", { size: 18 });
    scene.text(-100, -100, "Hidden", { size: 1 }).opacity = 0;
    expect(page(scene).minFontSize).toBe(18);
  });

  it("preserves the icon viewport alignment and literal title during symbol conversion", () => {
    const scene = new Scene();
    const icon = '<svg viewBox="0 0 8 8" preserveAspectRatio="none"><title>Use url(#cut) here</title>'
      + '<defs><clipPath id="cut"><circle r="4"/></clipPath></defs>'
      + '<rect width="8" height="8" fill="currentColor" clip-path="url(#cut)"/></svg>';
    scene.embedImageData(Buffer.from(icon), 0, 0, 80, 20);
    const { svg } = page(scene);
    expect.soft(svg).toContain('<title>Use url(#cut) here</title>');
    expect.soft(svg).toMatch(/<(?:symbol|svg)\b[^>]*preserveAspectRatio="none"/);
  });

  it("defers bundled icon tints to HTML and preserves original Excalidraw serialization", () => {
    const scene = new Scene();
    scene.placeAsset("person", 0, 0, 24, { registry: AssetRegistry.bundled("general"), tintRole: "changed" });
    const saved = structuredClone(scene.toObject());
    expect(page(scene).svg).toMatch(/<use\b[^>]*color="var\(--ld-accent\)"/);
    expect(scene.toObject()).toEqual(saved);
    expect(JSON.stringify(saved)).not.toMatch(/"(?:rawSvg|assetId|tintRole|semanticId|bindings|widthBudget|textMetrics)":/);
  });
});

describe("themes and scene compatibility", () => {
  it.each([
    ["t3-adaptive", undefined, "<rect", "var(--ld-primary)"],
    ["editorial", undefined, "<rect", "#245c96"],
    ["sketch", "adaptive", "<path", "var(--ld-primary)"],
    ["sketch", "paper", "<path", "#245c96"],
  ] as const)("renders %s with palette %s", (theme, sketchPalette, primitive, paint) => {
    const scene = new Scene();
    scene.rect(0, 0, 30, 20, { color: "#245c96", fillStyle: "hachure", backgroundColor: "#ffffff" });
    const { svg } = page(scene, { theme, sketchPalette });
    expect(svg).toContain(primitive);
    expect(svg).toContain(`stroke="${paint}"`);
    expect(page(scene, { theme, sketchPalette }).svg).toBe(svg);
  });

  it("prefers semantic roles, recognizes Draw colors, and adapts unknown hues and luminance", () => {
    expect(resolveHtmlColor("#245c96", "stroke", "t3-adaptive", undefined, "removed")).toBe("var(--ld-destructive)");
    expect(resolveHtmlColor("#f4f6f8", "fill", "t3-adaptive")).toBe("var(--ld-card)");
    expect(resolveHtmlColor("#151515", "text", "t3-adaptive")).toBe("var(--ld-fg)");
    expect(resolveHtmlColor("#af50cc", "fill", "t3-adaptive")).toMatch(/^color-mix\(in oklab, light-dark\(hsl\([^)]+\), hsl\([^)]+\)\) \d+%, var\(--ld-card\)\)$/);
  });

  it("maps canonical soft semantic surface tints to theme role tokens without falling back to generic hue math", () => {
    expect(resolveHtmlColor("#f0f9ff", "fill", "t3-adaptive")).toBe("color-mix(in oklab, var(--ld-primary) 14%, var(--ld-card))");
    expect(resolveHtmlColor("#e0f2fe", "fill", "t3-adaptive")).toBe("color-mix(in oklab, var(--ld-primary) 14%, var(--ld-card))");
    expect(resolveHtmlColor("#eef2ff", "fill", "t3-adaptive")).toBe("color-mix(in oklab, var(--ld-primary) 14%, var(--ld-card))");
    expect(resolveHtmlColor("#f0fdf4", "fill", "t3-adaptive")).toBe("color-mix(in oklab, var(--ld-success) 14%, var(--ld-card))");
    expect(resolveHtmlColor("#ecfdf5", "fill", "t3-adaptive")).toBe("color-mix(in oklab, var(--ld-success) 14%, var(--ld-card))");
    expect(resolveHtmlColor("#f5f3ff", "fill", "t3-adaptive")).toBe("color-mix(in oklab, var(--ld-accent) 14%, var(--ld-card))");
    expect(resolveHtmlColor("#fdf4ff", "fill", "t3-adaptive")).toBe("color-mix(in oklab, var(--ld-accent) 14%, var(--ld-card))");
    expect(resolveHtmlColor("#fffbeb", "fill", "t3-adaptive")).toBe("color-mix(in oklab, var(--ld-warning) 14%, var(--ld-card))");
    expect(resolveHtmlColor("#fef2f2", "fill", "t3-adaptive")).toBe("color-mix(in oklab, var(--ld-destructive) 14%, var(--ld-card))");
    expect(resolveHtmlColor("#fff1f2", "fill", "t3-adaptive")).toBe("color-mix(in oklab, var(--ld-destructive) 14%, var(--ld-card))");
    expect(resolveHtmlColor("#f9fafb", "fill", "t3-adaptive")).toBe("var(--ld-card)");
    expect(resolveHtmlColor("#f3f4f6", "fill", "t3-adaptive")).toBe("var(--ld-secondary)");
    expect(resolveHtmlColor("#e5e7eb", "fill", "t3-adaptive")).toBe("color-mix(in oklab, var(--ld-muted-fg) 14%, var(--ld-card))");
    expect(resolveHtmlColor("#f5f3ff", "fill", "sketch", "adaptive")).toBe("color-mix(in oklab, var(--ld-accent) 14%, var(--ld-card))");
    expect(resolveHtmlColor("#f5f3ff", "fill", "sketch", "paper")).toBe("#f5f3ff");
  });

  it("restricts pastel surface tint aliases to the fill channel so text and stroke never blend into the card surface", () => {
    const pastelSurfaces = [
      "#f0f9ff", "#e0f2fe", "#eef2ff",
      "#f0fdf4", "#ecfdf5",
      "#f5f3ff", "#fdf4ff",
      "#fffbeb",
      "#fef2f2", "#fff1f2",
      "#f9fafb", "#f3f4f6", "#e5e7eb",
      "#ffffff", "#f8fafc", "#f4f6f8", "#f1f5f9",
      "#eff6ff", "#e7f1fc", "#bfd5ed",
    ];
    for (const hex of pastelSurfaces) {
      for (const channel of ["text", "stroke"] as const) {
        const resolved = resolveHtmlColor(hex, channel, "t3-adaptive");
        expect(resolved, `${hex} on ${channel}`).not.toContain("var(--ld-card)");
        expect(resolved, `${hex} on ${channel}`).not.toBe("var(--ld-secondary)");
      }
    }
    // #fffbeb specifically resolves to adaptive foreground-blended text and lifted stroke, while staying a warning tint on fill.
    expect(resolveHtmlColor("#fffbeb", "fill", "t3-adaptive")).toBe("color-mix(in oklab, var(--ld-warning) 14%, var(--ld-card))");
    expect(resolveHtmlColor("#fffbeb", "text", "t3-adaptive")).toMatch(
      /^color-mix\(in oklab, light-dark\(hsl\([^)]+\), hsl\([^)]+\)\) 70%, var\(--ld-fg\)\)$/,
    );
    expect(resolveHtmlColor("#fffbeb", "stroke", "t3-adaptive")).toMatch(/^light-dark\(hsl\([^)]+\), hsl\([^)]+\)\)$/);
    // Explicit semantic roles still take precedence over hex aliases on every channel.
    expect(resolveHtmlColor("#fffbeb", "text", "t3-adaptive", undefined, "risk")).toBe(
      "color-mix(in oklab, var(--ld-warning) 55%, var(--ld-fg))",
    );
    expect(resolveHtmlColor("#fffbeb", "stroke", "t3-adaptive", undefined, "risk")).toBe("var(--ld-warning)");
    expect(resolveHtmlColor("#fffbeb", "text", "t3-adaptive", undefined, "default")).toBe("var(--ld-fg)");
    // Monochrome dark ink alias remains foreground across text/stroke.
    expect(resolveHtmlColor("#1f2937", "text", "t3-adaptive")).toBe("var(--ld-fg)");

    const scene = new Scene({ target: "t3-html", seed: 19 });
    scene.rect(0, 0, 180, 56, { color: "#b45309", backgroundColor: "#fffbeb", fillStyle: "solid" });
    scene.text(12, 18, "Untagged pastel label", { color: "#fffbeb", size: 14 });
    const { svg } = page(scene, { theme: "t3-adaptive" });
    expect(svg).toContain('fill="color-mix(in oklab, var(--ld-warning) 14%, var(--ld-card))"');
    expect(svg).toMatch(
      /<text\b[^>]*fill="color-mix\(in oklab, light-dark\(hsl\([^)]+\), hsl\([^)]+\)\) 70%, var\(--ld-fg\)\)"[^>]*><tspan[^>]*>Untagged pastel label<\/tspan>/,
    );
  });

  it("uses the T3 profile for authoring and keeps default exports free of HTML metadata", () => {
    const t3 = new Scene({ target: "t3-html" });
    expect(t3.widthBudget).toBe(712);
    expect(t3.textMetrics).toBe("helvetica");
    expect(t3.rect(1, 2, 3, 4).roughness).toBe(0);
    expect(t3.text(1, 2, "Text").fontFamily).toBe(2);

    const scene = new Scene();
    const rect = scene.rect(0, 0, 30, 20);
    const block = scene.group([rect]);
    const prior = structuredClone(scene.toObject());
    block.withSemanticId({ id: "legacy", kind: "node", role: "risk" });
    expect(page(scene).objects["node:legacy"].role).toBe("risk");
    expect(scene.toObject()).toEqual(prior);
    expect(Object.keys(prior).sort()).toEqual(["appState", "elements", "files", "source", "type", "version"]);
    expect(rect.roughness).toBe(1);
    expect(scene.text(0, 0, "Text").fontFamily).toBe(5);
  });

  it("matches hit geometry to ellipse, diamond, and rounded rect anchors and omits duplicate bare titles", () => {
    const scene = new Scene({ target: "t3-html" });
    const start = scene.ellipse(10, 20, 80, 40);
    scene.group([start]).withBindingTarget(start).withSemanticId({ kind: "node", id: "start", title: "Visitor arrives" });
    const decision = scene.diamond(120, 20, 60, 40);
    scene.group([decision]).withBindingTarget(decision).withSemanticId({ kind: "node", id: "decide", title: "Decide" });
    const card = scene.rect(210, 20, 100, 44, { roundness: { type: 3, value: 12 } });
    scene.group([card]).withBindingTarget(card).withSemanticId({ kind: "node", id: "card", title: "Card" });

    const { svg } = page(scene, {
      details: [
        { target: { kind: "node", id: "decide" }, summary: "Decide" },
        { target: { kind: "node", id: "card" }, summary: "Extra card context" },
      ],
    });
    const hitsMatch = /<g class="ld-hits">([\s\S]*?)<\/g><\/svg>/.exec(svg);
    expect(hitsMatch).toBeTruthy();
    const hits = hitsMatch![1];
    expect(hits).toMatch(/<ellipse[^>]*class="ld-hit"[^>]*data-locus-hit="node:start"[^>]*>/);
    expect(hits).not.toContain("<title>Visitor arrives</title>");
    expect(hits).toMatch(/<polygon[^>]*class="ld-hit"[^>]*data-locus-hit="node:decide"[^>]*>/);
    expect(hits).not.toContain("<title>Decide</title>");
    expect(hits).toMatch(/<rect[^>]*class="ld-hit"[^>]*data-locus-hit="node:card"[^>]*rx="14"[^>]*><title>Card\nExtra card context<\/title>/);
  });

  it("renders card and section titles with font-weight 600 while keeping body, note, and monospace code regular", () => {
    const scene = new Scene({ target: "t3-html", seed: 55 });
    const card = nodeCard(scene, {
      id: "payments",
      title: "Payments API",
      badge: "Node.js",
      width: 260,
      rows: [
        { text: "Validates card tokens", size: 13 },
        { text: "p99 = 14.2ms | err = 0.01%", size: 12, family: 3, role: "note" },
      ],
    });
    layout.section(scene, {
      title: "Core Services",
      x: 0,
      y: 0,
      children: [card.block],
    });
    scene.text(0, 260, "Standalone note copy", { size: 12 });
    scene.text(0, 290, "Custom Banner", { size: 16, textRole: "title" });
    scene.text(0, 320, "Explicit body text", { size: 12, textRole: "body" });
    scene.text(0, 345, "Explicit note text", { size: 12, textRole: "note" });
    scene.text(0, 370, "src/card/text-fit.ts", { size: 12, width: 96, family: 3, textRole: "code" });

    // Excalidraw JSON stays clean: textRole lives only in WeakMap metadata.
    const serialized = JSON.stringify(scene.toObject());
    expect(serialized).not.toContain("textRole");

    const { svg } = page(scene);
    const textTagFor = (content: string) => {
      const escaped = content.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const match = new RegExp(`<text\\b[^>]*>(?:<tspan[^>]*>[^<]*</tspan>)*<tspan[^>]*>${escaped}</tspan>`).exec(svg);
      expect(match, `expected <text> containing '${content}'`).toBeTruthy();
      return match![0];
    };

    // Card title, section title, and explicit textRole:"title" are semibold (600).
    for (const heading of ["Core Services", "Payments API", "Custom Banner"]) {
      const tag = textTagFor(heading);
      expect(tag).toContain("ld-text-title");
      expect(tag).toContain('data-locus-text-role="title"');
      expect(tag).toContain('font-weight="600"');
    }

    // Body prose, monospace metric row, badge, and standalone note stay regular weight.
    const bodyTag = textTagFor("Validates card tokens");
    expect(bodyTag).not.toContain("ld-text-title");
    expect(bodyTag).not.toContain("font-weight=");

    const monoTag = textTagFor("p99 = 14.2ms | err = 0.01%");
    expect(monoTag).toContain("ld-font-mono");
    expect(monoTag).toContain('data-locus-font="mono"');
    expect(monoTag).not.toContain("ld-text-title");
    expect(monoTag).not.toContain("font-weight=");

    const badgeTag = textTagFor("Node.js");
    expect(badgeTag).not.toContain("ld-text-title");
    expect(badgeTag).not.toContain("font-weight=");

    const noteTag = textTagFor("Standalone note copy");
    expect(noteTag).not.toContain("ld-text-title");
    expect(noteTag).not.toContain("font-weight=");

    // Explicit non-title textRole values emit data-locus-text-role without bolding,
    // and raw allocated monospace text wraps cleanly at code delimiters in HTML/SVG.
    for (const [label, role] of [["Explicit body text", "body"], ["Explicit note text", "note"]] as const) {
      const tag = textTagFor(label);
      expect(tag).toContain(`data-locus-text-role="${role}"`);
      expect(tag).not.toContain("ld-text-title");
      expect(tag).not.toContain("font-weight=");
    }
    const rawCodeTag = /<text\b[^>]*data-locus-text-role="code"[^>]*>([\s\S]*?)<\/text>/.exec(svg);
    expect(rawCodeTag).toBeTruthy();
    expect(rawCodeTag![0]).toContain("ld-font-mono");
    expect(rawCodeTag![0]).not.toContain("ld-text-title");
    expect(rawCodeTag![0]).not.toContain("font-weight=");
    expect(rawCodeTag![1]).toContain(">src/card/</tspan>");

    // Packaged HTML stylesheet defines .ld-text-title { font-weight: 600; }.
    const html = toHtmlDocument(scene.renderHtml().artifact, { target: "t3" });
    expect(html).toMatch(/\.ld-text-title\s*\{\s*font-weight:\s*600;/);

    // Sequence diagram notes stay unbolded while diagram and participant titles are bold.
    const seq = buildDiagramSpec({
      template: "sequence.interaction",
      title: "Checkout",
      participants: [{ id: "web", name: "Web" }, { id: "api", name: "API" }],
      messages: [{ id: "m1", from: "web", to: "api", label: "Submit", kind: "call" }],
      notes: [{ id: "n1", message: "m1", text: "Retries with backoff" }],
    });
    expect(seq.ok).toBe(true);
    if (!seq.ok) return;
    const seqSvg = page(seq.scene).svg;
    expect(seqSvg).toMatch(/<text[^>]*font-weight="600"[^>]*><tspan[^>]*>Checkout<\/tspan>/);
    expect(seqSvg).toMatch(/<text[^>]*font-weight="600"[^>]*><tspan[^>]*>Web<\/tspan>/);
    const seqNoteMatch = /<text\b[^>]*>(?:<tspan[^>]*>[^<]*<\/tspan>)*<tspan[^>]*>1\. Note<\/tspan>/.exec(seqSvg);
    expect(seqNoteMatch).toBeTruthy();
    expect(seqNoteMatch![0]).not.toContain("font-weight=");
  });
});
