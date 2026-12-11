import { describe, expect, it } from "vitest";
import {
  BLUE,
  Bounds,
  CHAR_WIDTH_RATIO,
  Colors,
  EXCALIFONT,
  GREEN,
  MONOSPACE,
  PlacedBlock,
  Scene,
  TextStyle,
  accentRoles,
  assertDiagramHealthy,
  avoidOverlap,
  diagram,
  fitText,
  legendNeeded,
  measureText,
  nodeCard,
  resolveColor,
  textBox,
  validateDiagram,
} from "../../src/index.js";
import { boundsFor, elementBounds } from "../../src/authoring/bounds.js";

const LONG_TOKEN = "publish_batch_with_optional_reindex";

describe("fitText measured text", () => {
  it("wraps a long code token by delimiters within the available width", () => {
    const width = 180;
    const size = 14;
    const fitted = fitText(LONG_TOKEN, { width, size });

    expect(fitted.lines.length).toBeGreaterThan(1);
    expect(fitted.text).toContain("\n");
    expect(fitted.height).toBeGreaterThan(size * fitted.lineHeight); // taller than one line

    for (const line of fitted.lines) {
      expect(line.length * size * CHAR_WIDTH_RATIO).toBeLessThanOrEqual(width + 1);
    }
  });

  it("throws in strict overflow mode with a message naming the id", () => {
    expect(() =>
      fitText(LONG_TOKEN, {
        width: 60,
        size: 18,
        minSize: 14,
        maxLines: 1,
        overflow: "error",
        id: "reindex_node",
      }),
    ).toThrowError(/reindex_node/);
  });

  it("reports overflow without throwing in shrink mode (default)", () => {
    const fitted = fitText(LONG_TOKEN, { width: 60, size: 18, minSize: 14, maxLines: 1 });
    expect(fitted.overflowed).toBe(true);
    expect(fitted.warnings.length).toBeGreaterThan(0);
  });
});

describe("nodeCard primitive", () => {
  function buildCard(): ReturnType<typeof nodeCard> {
    const scene = new Scene({ seed: 11 });
    return nodeCard(scene, {
      id: "publisher",
      title: "publish_batch_with_optional_reindex handler",
      bullets: [
        "ReviewRecord.metadata carries the full review payload",
        "Review.decide is invoked once per document row",
      ],
      width: 320,
      padding: 16,
    });
  }

  it("keeps every text inside the frame padding and shares one group", () => {
    const card = buildCard();
    const frame = card.bounds;
    const padding = 16;
    const eps = 1;

    expect(card.texts.length).toBeGreaterThanOrEqual(3); // title + 2 bullets
    for (const text of card.texts) {
      const tb = elementBounds(text);
      expect(tb.left).toBeGreaterThanOrEqual(frame.left + padding - eps);
      expect(tb.right).toBeLessThanOrEqual(frame.right - padding + eps);
      expect(tb.top).toBeGreaterThanOrEqual(frame.top + padding - eps);
      expect(tb.bottom).toBeLessThanOrEqual(frame.bottom - padding + eps);
    }

    expect(card.groupId).not.toBe("");
    for (const element of card.block.elements) {
      expect(Array.isArray(element.groupIds)).toBe(true);
      expect(element.groupIds as string[]).toContain(card.groupId);
    }
  });

  it("emits ordinary editable rectangle/text elements (no flattened SVG)", () => {
    const scene = new Scene({ seed: 12 });
    const card = nodeCard(scene, { id: "n1", title: "Service", bullets: ["does a thing"], width: 300 });

    expect(card.frame.type).toBe("rectangle");
    for (const text of card.texts) {
      expect(text.type).toBe("text");
    }
    for (const element of card.block.elements) {
      expect(["rectangle", "text", "image"]).toContain(element.type);
    }

    const json = JSON.parse(scene.toJson());
    const types = (json.elements as Array<{ type: string }>).map((element) => element.type);
    expect(types).toContain("rectangle");
    expect(types.filter((type) => type === "text").length).toBeGreaterThanOrEqual(2);
  });

  it("measures a technology badge inside the editable card", () => {
    const scene = new Scene({ seed: 14 });
    const card = nodeCard(scene, {
      id: "api",
      title: "Insights API",
      bullets: ["Applies reporting and access rules."],
      badge: "Node.js / TypeScript",
      width: 300,
      strict: true,
    });

    expect(card.badge).not.toBeNull();
    expect(card.badge?.frame.type).toBe("rectangle");
    expect(card.badge?.text.type).toBe("text");
    expect(card.badge?.text.text).toBe("Node.js / TypeScript");

    const frameBounds = elementBounds(card.frame);
    const badgeBounds = elementBounds(card.badge!.frame);
    const badgeTextBounds = elementBounds(card.badge!.text);
    expect(badgeBounds.left).toBeGreaterThan(frameBounds.left);
    expect(badgeBounds.right).toBeLessThan(frameBounds.right);
    expect(badgeBounds.bottom).toBeLessThan(frameBounds.bottom);
    expect(badgeTextBounds.left).toBeGreaterThan(badgeBounds.left);
    expect(badgeTextBounds.right).toBeLessThan(badgeBounds.right);
    expect(badgeTextBounds.bottom).toBeLessThan(badgeBounds.bottom);
    expect(card.block.elements).toContain(card.badge!.frame);
    expect(card.block.elements).toContain(card.badge!.text);
  });

  it("throws in strict mode when text cannot fit", () => {
    const scene = new Scene({ seed: 13 });
    expect(() =>
      nodeCard(scene, {
        id: "tight",
        title: LONG_TOKEN,
        width: 80,
        titleMaxLines: 1,
        strict: true,
      }),
    ).toThrowError(/tight/);
  });

  it("supports iconLayout: 'left-column' and minHeight/min_height with zero icon/text overlap", () => {
    const scene = new Scene({ seed: 15 });
    const shortCard = nodeCard(scene, {
      id: "lc_empty",
      title: "CPT",
      iconId: "model_refresh",
      iconSize: 44,
      iconLayout: "left-column",
      width: 240,
      minHeight: 96,
      bullets: [],
    });
    expect(shortCard.bounds.height).toBe(96);
    expect(shortCard.icon).not.toBeNull();
    expect(shortCard.texts).toHaveLength(1);
    const shortIcon = elementBounds(shortCard.icon!);
    const shortTitle = elementBounds(shortCard.texts[0]);
    expect(shortIcon.right).toBeLessThan(shortTitle.left);
    expect(shortIcon.centerY).toBeCloseTo(shortCard.bounds.centerY, 4);
    expect(shortTitle.centerY).toBeCloseTo(shortCard.bounds.centerY, 4);

    const aliasCard = nodeCard(scene, {
      id: "lc_alias",
      title: "Alias check",
      icon_id: "api_connector",
      icon_layout: "left-column",
      icon_gap: 20,
      min_height: 110,
      width: 260,
      y: 120,
    });
    expect(aliasCard.bounds.height).toBe(110);
    expect(aliasCard.icon).not.toBeNull();
    expect(elementBounds(aliasCard.texts[0]).left - elementBounds(aliasCard.icon!).right).toBeCloseTo(20, 4);

    const wrappedCard = nodeCard(scene, {
      id: "lc_wrapped",
      title: "sharedState (in-memory singleton orchestrator)",
      iconId: "memory_database",
      iconSize: 44,
      iconLayout: "left-column",
      width: 260,
      minHeight: 112,
      y: 260,
      bullets: [
        "Tracks active execution plans and retry state",
        "Persists checkpoint snapshots across turns",
      ],
    });
    expect(wrappedCard.bounds.height).toBeGreaterThanOrEqual(112);
    expect(wrappedCard.icon).not.toBeNull();
    const wIcon = elementBounds(wrappedCard.icon!);
    const wFrame = elementBounds(wrappedCard.frame);
    expect(String(wrappedCard.texts[0].text)).toContain("\n");
    for (const text of wrappedCard.texts) {
      const tb = elementBounds(text);
      expect(tb.left).toBeGreaterThanOrEqual(wIcon.right + 11);
      expect(tb.right).toBeLessThanOrEqual(wFrame.right - 15);
      expect(tb.top).toBeGreaterThanOrEqual(wFrame.top + 15);
      expect(tb.bottom).toBeLessThanOrEqual(wFrame.bottom - 15);
    }
    for (let i = 1; i < wrappedCard.texts.length; i += 1) {
      const prev = elementBounds(wrappedCard.texts[i - 1]);
      const curr = elementBounds(wrappedCard.texts[i]);
      expect(curr.top).toBeGreaterThanOrEqual(prev.bottom - 0.5);
    }
    expect(wrappedCard.groupId).not.toBe("");
    for (const el of wrappedCard.block.elements) {
      expect(el.groupIds).toContain(wrappedCard.groupId);
    }
  });
});

describe("avoidOverlap resolver", () => {
  function note(scene: Scene, id: string, x: number, y: number): { id: string; block: PlacedBlock; kind: "note" } {
    const rect = scene.rect(x, y, 120, 48);
    return { id, block: new PlacedBlock([rect], boundsFor([rect])), kind: "note" };
  }

  it("pushes the later overlapping note down and preserves reading order", () => {
    const scene = new Scene({ seed: 21 });
    const first = note(scene, "note_a", 0, 0);
    const second = note(scene, "note_b", 12, 12); // overlaps first
    const items = [first, second];

    const result = avoidOverlap(items, { gap: 16 });

    // Reading order unchanged
    expect(items[0].id).toBe("note_a");
    expect(items[1].id).toBe("note_b");
    // First note did not move; second moved down clear of the first
    expect(first.block.bounds.top).toBe(0);
    expect(second.block.bounds.top).toBeGreaterThanOrEqual(first.block.bounds.bottom + 16 - 1);
    expect(result.moved.find((m) => m.id === "note_b")?.dy ?? 0).toBeGreaterThan(0);
  });
});

describe("validateDiagram gate", () => {
  it("catches a block collision and names both ids", () => {
    const result = validateDiagram({
      blocks: [
        { id: "alpha", bounds: new Bounds(0, 0, 100, 100) },
        { id: "beta", bounds: new Bounds(50, 50, 100, 100) },
      ],
      gap: 8,
    });

    expect(result.ok).toBe(false);
    const overlap = result.errors.find((issue) => issue.code === "block-overlap");
    expect(overlap).toBeTruthy();
    expect(overlap?.ids).toEqual(expect.arrayContaining(["alpha", "beta"]));
  });

  it("catches an arrow passing through an unrelated block, ignoring source/target", () => {
    const result = validateDiagram({
      blocks: [
        { id: "src", bounds: new Bounds(0, 0, 80, 80) },
        { id: "mid", bounds: new Bounds(150, 0, 80, 80) },
        { id: "dst", bounds: new Bounds(300, 0, 80, 80) },
      ],
      edges: [{ id: "edge1", points: [[80, 40], [300, 40]], from: "src", to: "dst" }],
      gap: 8,
    });

    const through = result.errors.find((issue) => issue.code === "arrow-through-block");
    expect(through).toBeTruthy();
    expect(through?.ids).toEqual(expect.arrayContaining(["edge1", "mid"]));
    // Source/target must not be reported as arrow-through.
    expect(result.errors.some((issue) => issue.code === "arrow-through-block" && issue.ids.includes("src"))).toBe(false);
    expect(result.errors.some((issue) => issue.code === "arrow-through-block" && issue.ids.includes("dst"))).toBe(false);
  });

  it("reports an overlapping arrow label as a collision", () => {
    const result = validateDiagram({
      blocks: [{ id: "node", bounds: new Bounds(0, 0, 120, 80) }],
      edges: [
        {
          id: "edge_lbl",
          points: [[120, 40], [220, 40]],
          from: "node",
          label: { id: "edge_lbl_text", bounds: new Bounds(60, 30, 140, 24) },
        },
      ],
    });

    const overlap = result.errors.find((issue) => issue.code === "block-overlap");
    expect(overlap).toBeTruthy();
    expect(overlap?.ids).toEqual(expect.arrayContaining(["node", "edge_lbl_text"]));
  });

  it("tolerateEdgeLabelOverlap lets a label overlap its own edge's endpoint card", () => {
    const result = validateDiagram({
      blocks: [{ id: "node", bounds: new Bounds(0, 0, 120, 80) }],
      edges: [
        {
          id: "edge_lbl",
          points: [[120, 40], [220, 40]],
          from: "node",
          label: { id: "edge_lbl_text", bounds: new Bounds(60, 30, 140, 24) },
        },
      ],
      tolerateEdgeLabelOverlap: true,
    });

    expect(result.errors.some((issue) => issue.code === "block-overlap")).toBe(false);
  });

  it("tolerateEdgeLabelOverlap warns (never errors) on residual label-label overlap", () => {
    const minor = validateDiagram({
      edges: [
        { id: "e1", points: [[0, 0], [400, 0]], from: "x", label: { id: "l1", bounds: new Bounds(0, 0, 120, 24) } },
        { id: "e2", points: [[0, 0], [400, 0]], from: "y", label: { id: "l2", bounds: new Bounds(110, 0, 120, 24) } },
      ],
      tolerateEdgeLabelOverlap: true,
    });
    expect(minor.issues.some((issue) => issue.code === "label-overlap")).toBe(false); // below threshold

    const notable = validateDiagram({
      edges: [
        { id: "e1", points: [[0, 0], [400, 0]], from: "x", label: { id: "l1", bounds: new Bounds(180, 100, 120, 24) } },
        { id: "e2", points: [[0, 0], [400, 0]], from: "y", label: { id: "l2", bounds: new Bounds(185, 104, 120, 24) } },
      ],
      tolerateEdgeLabelOverlap: true,
    });
    // A residual notable overlap is a cosmetic warning, not a failure.
    expect(notable.ok).toBe(true);
    expect(notable.errors).toHaveLength(0);
    const overlap = notable.warnings.find((issue) => issue.code === "label-overlap");
    expect(overlap).toBeTruthy();
    expect(overlap?.ids).toEqual(expect.arrayContaining(["l1", "l2"]));
  });

  it("assertDiagramHealthy passes for a clean diagram and throws for a dirty one", () => {
    expect(() =>
      assertDiagramHealthy({
        blocks: [
          { id: "a", bounds: new Bounds(0, 0, 100, 80) },
          { id: "b", bounds: new Bounds(200, 0, 100, 80) },
        ],
        edges: [{ id: "e", points: [[100, 40], [200, 40]], from: "a", to: "b" }],
        gap: 8,
      }),
    ).not.toThrow();

    expect(() =>
      assertDiagramHealthy({
        blocks: [
          { id: "a", bounds: new Bounds(0, 0, 100, 80) },
          { id: "b", bounds: new Bounds(20, 20, 100, 80) },
        ],
      }),
    ).toThrowError(/validation failed/);
  });
});

describe("Colors glossary", () => {
  it("defaults to monotone blue and resolves roles", () => {
    expect(resolveColor(undefined)).toBe(BLUE);
    expect(resolveColor("added")).toBe(Colors.added);
    expect(Colors.added).toBe(GREEN);
    expect(resolveColor("#abcdef")).toBe("#abcdef");
  });

  it("recommends a legend only when more than one accent role is used", () => {
    expect(legendNeeded(["added"])).toBe(false);
    expect(legendNeeded(["default", "note", "external"])).toBe(false);
    expect(legendNeeded(["added", "changed"])).toBe(true);
    expect(accentRoles(["default", "added", "note", "added"])).toEqual(["added"]);
  });

  it("nodeCard honors per-row color and role overrides while falling back to spec.color", () => {
    const scene = new Scene({ seed: 33 });
    const card = nodeCard(scene, {
      id: "colored_rows",
      title: "Service Status",
      color: "#1e293b",
      rows: [
        { text: "Owner: Payments", role: "note" },
        { text: "SLO: 99.95% met", role: "added" },
        { text: "Alert: p99 elevated", color: "risk" },
        { text: "Custom hex accent", color: "#0ea5e9" },
        { text: "Inherited card ink" },
      ],
    });

    // card.texts[0] is the title, followed by the 5 row text elements.
    expect(card.texts).toHaveLength(6);
    expect(card.texts[0].strokeColor).toBe("#1e293b");
    expect(card.texts[1].strokeColor).toBe(Colors.note);
    expect(card.texts[2].strokeColor).toBe(Colors.added);
    expect(card.texts[3].strokeColor).toBe(Colors.risk);
    expect(card.texts[4].strokeColor).toBe("#0ea5e9");
    expect(card.texts[5].strokeColor).toBe("#1e293b");
  });
});

describe("per-row monospace and handwritten font preservation", () => {
  it("preserves explicit monospace family on handwritten scenes without affecting non-monospace defaults", () => {
    const scene = new Scene({ style: "handwritten", seed: 41 });
    const defaultText = scene.text(0, 0, "Regular handwritten");
    const overriddenSans = scene.text(0, 30, "Proportional sans overridden", { family: 2 });
    const explicitMono = scene.text(0, 60, "p99 = 12.4ms", { size: 13, family: MONOSPACE });
    const styledMono = scene.text(0, 90, "sha256:9f86d08", { style: new TextStyle({ size: 13, family: 3 }) });
    const comicShanns = scene.text(0, 120, "const x = 1;", { size: 13, family: 8 });
    const monoBox = textBox(scene, 0, 150, "src/card/text-fit.ts", { width: 110, size: 13, family: 3 });

    expect(defaultText.fontFamily).toBe(EXCALIFONT);
    expect(overriddenSans.fontFamily).toBe(EXCALIFONT);
    expect(explicitMono.fontFamily).toBe(3);
    expect(styledMono.fontFamily).toBe(3);
    expect(comicShanns.fontFamily).toBe(8);
    expect(monoBox.element.fontFamily).toBe(3);
    expect(monoBox.fitted.lines.length).toBeGreaterThan(1);

    // measureText uses monospace advances when family: 3 is specified even with proportional metrics.
    const narrow = "il1./:il1./:il1./:";
    expect(measureText(narrow, { size: 13, metrics: "helvetica", family: 3 }).width)
      .toBeGreaterThan(measureText(narrow, { size: 13, metrics: "helvetica" }).width * 1.5);
  });

  it("renders mixed proportional and monospace rows in nodeCard on handwritten and t3-html scenes", () => {
    const handwritten = new Scene({ style: "handwritten", seed: 42 });
    const hwCard = nodeCard(handwritten, {
      id: "exp_hw",
      title: "Experiment A/B",
      width: 240,
      strict: true,
      rows: [
        { text: "Checkout funnel conversion lift", size: 13, maxLines: 2 },
        { text: "delta = +1.42% (p = 0.003, n = 48,200)", size: 12, family: 3, maxLines: 3 },
        { text: "src/experiments/checkout-v2.ts", size: 12, family: 3, role: "note", maxLines: 3 },
      ],
    });
    expect(hwCard.overflowed).toBe(false);
    expect(hwCard.texts).toHaveLength(4);
    expect(hwCard.texts[0].fontFamily).toBe(EXCALIFONT);
    expect(hwCard.texts[1].fontFamily).toBe(EXCALIFONT);
    expect(hwCard.texts[2].fontFamily).toBe(3);
    expect(hwCard.texts[3].fontFamily).toBe(3);
    // Monospace formula row wrapped cleanly to fit inside the 240px frame (208px inner width).
    expect(String(hwCard.texts[2].text)).toContain("\n");
    for (const text of hwCard.texts) {
      const tb = elementBounds(text);
      expect(tb.right).toBeLessThanOrEqual(hwCard.bounds.right - 15);
      expect(tb.bottom).toBeLessThanOrEqual(hwCard.bounds.bottom - 15);
    }

    const t3 = new Scene({ target: "t3-html", seed: 43 });
    const t3Card = nodeCard(t3, {
      id: "exp_t3",
      title: "Latency Budget",
      width: 220,
      strict: true,
      rows: [
        { text: "API gateway response budget", size: 13 },
        { text: "il1./:il1./:il1./:il1./:il1./:", size: 13, family: 3, maxLines: 3 },
      ],
    });
    expect(t3Card.overflowed).toBe(false);
    expect(t3Card.texts[0].fontFamily).toBe(2);
    expect(t3Card.texts[1].fontFamily).toBe(2);
    expect(t3Card.texts[2].fontFamily).toBe(3);
    // Wrapped because monospace width exceeds 188px inner width even though Helvetica would fit on one line.
    expect(String(t3Card.texts[2].text)).toContain("\n");

    // diagram.flow annotation cards preserve per-row monospace family even on handwritten scenes.
    const flowScene = new Scene({ style: "handwritten", seed: 44 });
    const flow = diagram.flow(flowScene, {
      nodes: { api: { title: "API", bullets: ["serves traffic"] } },
      annotations: {
        metrics: {
          title: "SLOs",
          items: [
            { text: "Latency target", role: "note" },
            { text: "p99 <= 25ms", role: "added", family: 3 },
          ],
        },
      },
    }).layout();
    expect(flow.notes.metrics.texts).toHaveLength(3);
    expect(flow.notes.metrics.texts[0].fontFamily).toBe(EXCALIFONT);
    expect(flow.notes.metrics.texts[1].fontFamily).toBe(EXCALIFONT);
    expect(flow.notes.metrics.texts[2].fontFamily).toBe(3);
  });

  it("applies semantic soft tints, dark bodyColor, and align in nodeCard while keeping style:'default' P12-invariant", () => {
    const handwritten = new Scene({ style: "handwritten", seed: 70 });
    const roleExpected: Array<[import("../../src/index.js").ColorRole, string]> = [
      ["default", "#eff6ff"],
      ["added", "#f0fdf4"],
      ["changed", "#f5f3ff"],
      ["risk", "#fffbeb"],
      ["removed", "#fef2f2"],
      ["note", "#f8fafc"],
      ["external", "#f8fafc"],
    ];
    for (const [role, expectedTint] of roleExpected) {
      const card = nodeCard(handwritten, {
        id: `hw_${role}`,
        title: `Card ${role}`,
        bullets: ["Readable body copy"],
        color: role,
        width: 240,
      });
      expect(card.frame.backgroundColor).toBe(expectedTint);
      expect(card.frame.backgroundColor).not.toBe("#bfd5ed");
      expect(card.frame.fillStyle).toBe("solid");
      expect(card.texts[1].strokeColor).toBe("#1e293b");
    }

    // Explicit backgroundColor, bodyColor, align, and per-row overrides work cleanly.
    const custom = nodeCard(handwritten, {
      id: "hw_custom",
      title: "Centered Gate",
      width: 240,
      color: "#0369a1",
      backgroundColor: "#e0f2fe",
      bodyColor: "#000000",
      align: "center",
      rows: [
        { text: "Default body row", size: 13 },
        { text: "Explicit role row", size: 13, role: "added" },
      ],
    });
    expect(custom.frame.backgroundColor).toBe("#e0f2fe");
    expect(custom.frame.fillStyle).toBe("solid");
    expect(custom.texts[0].textAlign).toBe("center");
    expect(custom.texts[1].textAlign).toBe("center");
    expect(custom.texts[1].strokeColor).toBe("#000000");
    expect(custom.texts[2].textAlign).toBe("center");
    expect(custom.texts[2].strokeColor).toBe("#087f3f");

    // Adaptive HTML keeps handwritten/bodyColor rows in var(--ld-fg) and respects explicit row hex colors
    // instead of letting the card's status role override them.
    const htmlCardScene = new Scene({ style: "handwritten", seed: 72 });
    nodeCard(htmlCardScene, {
      id: "hw_added_html",
      title: "Added Service",
      color: "added",
      bodyColor: "#1e293b",
      width: 240,
      rows: [
        { text: "Body copy stays neutral", size: 13 },
        { text: "Custom hex accent", size: 13, color: "#af50cc" },
        { text: "Explicit risk role", size: 13, role: "risk" },
      ],
    });
    const renderedSvg = htmlCardScene.renderHtml({ theme: "t3-adaptive" }).artifact.pages[0].svg;
    const textTagFor = (content: string) => {
      const match = new RegExp(`<text\\b[^>]*>(?:<tspan[^>]*>[^<]*</tspan>)*<tspan[^>]*>${content}</tspan>`).exec(renderedSvg);
      expect(match, `expected <text> containing '${content}'`).toBeTruthy();
      return match![0];
    };
    expect(textTagFor("Added Service")).toContain('fill="color-mix(in oklab, var(--ld-success) 55%, var(--ld-fg))"');
    expect(textTagFor("Body copy stays neutral")).toContain('fill="var(--ld-fg)"');
    expect(textTagFor("Custom hex accent")).not.toContain("var(--ld-success)");
    expect(textTagFor("Explicit risk role")).toContain('fill="color-mix(in oklab, var(--ld-warning) 55%, var(--ld-fg))"');

    // P12 invariant: style:"default" with omitted backgroundColor/bodyColor/align keeps transparent fill,
    // stroke-colored body rows, and left alignment.
    const defaultScene = new Scene({ style: "default", seed: 71 });
    const legacyCard = nodeCard(defaultScene, {
      id: "legacy_default",
      title: "Legacy Card",
      bullets: ["Same stroke color"],
      color: "risk",
      width: 240,
    });
    expect(legacyCard.frame.backgroundColor).toBe("transparent");
    expect(legacyCard.frame.strokeWidth).toBe(1);
    expect(legacyCard.texts[0].textAlign).toBe("left");
    expect(legacyCard.texts[1].textAlign).toBe("left");
    expect(legacyCard.texts[1].strokeColor).toBe(legacyCard.frame.strokeColor);
  });
});
