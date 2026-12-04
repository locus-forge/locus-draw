import { describe, expect, it } from "vitest";
import {
  Scene,
  assertNativeBindings,
  fitText,
  layout,
  measureText,
  textBox,
} from "../../src/index.js";

describe("composable primitives and authoring ergonomics", () => {
  it("applies direct styling options and rejects non-finite coordinates on Scene shapes", () => {
    const scene = new Scene({ style: "handwritten", seed: 101 });
    const rect = scene.rect(10, 20, 120, 60, {
      color: "#1d4ed8",
      backgroundColor: "#eff6ff",
      fillStyle: "solid",
      roughness: 0,
      cornerRadius: 10,
      opacity: 90,
    });
    expect(rect.strokeColor).toBe("#1d4ed8");
    expect(rect.backgroundColor).toBe("#eff6ff");
    expect(rect.fillStyle).toBe("solid");
    expect(rect.roughness).toBe(0);
    expect(rect.opacity).toBe(90);
    expect(rect.roundness).toEqual({ type: 3, value: 10 });

    const dot = scene.ellipse(5, 5, 16, 16, {
      color: "#2563eb",
      backgroundColor: "#2563eb",
      fillStyle: "solid",
      roughness: 0,
    });
    expect(dot.backgroundColor).toBe("#2563eb");
    expect(dot.roughness).toBe(0);

    expect(() => scene.rect(Number.NaN, 0, 10, 10)).toThrow(/finite number/);
    expect(() => scene.line([[0, 0], [Number.POSITIVE_INFINITY, 10]])).toThrow(/finite coordinates/);
    expect(() => scene.text(0, Number.NaN, "oops")).toThrow(/finite number/);
  });

  it("supports handwritten metrics in measureText and balanced wrapping in fitText", () => {
    const approx = measureText("build-skill-catalog.mjs", { size: 15 });
    const handwritten = measureText("build-skill-catalog.mjs", { size: 15, metrics: "handwritten" });
    expect(handwritten.width).toBeGreaterThan(0);
    expect(handwritten.width).not.toBe(approx.width);

    const plain = fitText("Executable entry compiled into dist/bin/ for build and settings commands.", {
      width: 340,
      size: 13,
      metrics: "handwritten",
    });
    const balanced = fitText("Executable entry compiled into dist/bin/ for build and settings commands.", {
      width: 340,
      size: 13,
      metrics: "handwritten",
      balanceLines: true,
    });
    expect(balanced.lines.length).toBe(plain.lines.length);
    expect(balanced.width).toBeLessThanOrEqual(340);
    // Balanced last line should not be a tiny 1-word orphan compared to greedy wrap
    expect(balanced.lines[balanced.lines.length - 1].length).toBeGreaterThanOrEqual(
      plain.lines[plain.lines.length - 1].length,
    );
  });

  it("rejects non-object options in measureText and defaults textBox metrics on handwritten scenes", () => {
    expect(() => measureText("Sample", 14 as never)).toThrow(TypeError);
    expect(() => measureText("Sample", 14 as never)).toThrow(/\{ size: 14, metrics: "handwritten" \}/);
    expect(() => measureText("Sample", null as never)).toThrow(TypeError);
    expect(() => measureText("Sample", [] as never)).toThrow(TypeError);
    expect(measureText("Sample").width).toBeGreaterThan(0);
    expect(measureText("Sample", undefined).width).toBe(measureText("Sample", {}).width);

    const handwrittenScene = new Scene({ style: "handwritten", seed: 110 });
    const defaultBox = textBox(handwrittenScene, 0, 0, "Billing service status", { width: 145, size: 12 });
    const approxBox = textBox(handwrittenScene, 0, 40, "Billing service status", {
      width: 145,
      size: 12,
      metrics: "approximate",
    });
    expect(defaultBox.fitted.lines).toHaveLength(1);
    expect(approxBox.fitted.lines).toHaveLength(2);

    class GetterOptions {
      #width = 145;
      get width() { return this.#width; }
      get size() { return 12; }
    }
    const getterBox = textBox(handwrittenScene, 0, 80, "Billing service status", new GetterOptions());
    expect(getterBox.fitted.lines).toHaveLength(1);
    expect(getterBox.element.width).toBe(145);

    const frozenOptions = Object.freeze({ width: 55, size: 14, metrics: undefined });
    const frozenBox = textBox(handwrittenScene, 0, 100, "Check      status", frozenOptions);
    expect(frozenBox.overflowed).toBe(false);
    expect(frozenBox.fitted.lines).toEqual(["Check", "status"]);
    expect(frozenBox.fitted.width).toBeLessThanOrEqual(55);

    const repeatedSpacesNarrow = textBox(handwrittenScene, 0, 120, "Check      status", { width: 45, size: 14 });
    expect(repeatedSpacesNarrow.overflowed).toBe(false);
    expect(repeatedSpacesNarrow.fitted.lines[0]).toBe("Check");
    expect(repeatedSpacesNarrow.fitted.width).toBeLessThanOrEqual(45);

    const repeatedSpaces = textBox(handwrittenScene, 0, 160, "Check      status", { width: 55, size: 14 });
    expect(repeatedSpaces.overflowed).toBe(false);
    expect(repeatedSpaces.fitted.lines).toEqual(["Check", "status"]);
    expect(repeatedSpaces.fitted.width).toBeLessThanOrEqual(55);

    const helveticaSpaces = fitText("Check      status", { width: 55, size: 14, metrics: "helvetica" });
    expect(helveticaSpaces.overflowed).toBe(false);
    expect(helveticaSpaces.lines).toEqual(["Check", "status"]);
    expect(helveticaSpaces.width).toBeLessThanOrEqual(55);
  });

  it("draws native editable folderGlyph, fileGlyph, badge, and pill blocks", () => {
    const scene = new Scene({ style: "handwritten", seed: 102 });
    const folder = layout.folderGlyph(scene, 10, 10);
    const file = layout.fileGlyph(scene, 40, 10);
    const num = layout.badge(scene, 80, 10, 3);
    const tag = layout.pill(scene, 120, 10, "src/authoring/scene.ts");

    expect(Object.keys(scene.files)).toHaveLength(0);
    expect(folder.elements.every((el) => el.roughness === 0)).toBe(true);
    expect(file.elements.every((el) => el.roughness === 0)).toBe(true);
    expect(num.bindingTarget?.type).toBe("ellipse");
    expect(tag.bindingTarget?.type).toBe("rectangle");
    expect(tag.bounds.width).toBeGreaterThan(100);
  });

  it("composes indentedTree and calloutRail with native Excalidraw bindings", () => {
    const scene = new Scene({ style: "handwritten", seed: 103 });
    const tree = layout.indentedTree(scene, {
      id: "root",
      name: "repo/",
      kind: "folder",
      children: [
        { id: "pkg", name: "package.json", kind: "file", highlighted: true },
        {
          id: "src",
          name: "src/",
          kind: "folder",
          children: [
            { id: "index", name: "index.ts", kind: "file", highlighted: true },
          ],
        },
      ],
    }, { x: 40, y: 80, highlightStyle: "pill" });

    const rail = layout.calloutRail(scene, [
      {
        id: "c1",
        anchor: tree.rows.pkg.anchorBlock,
        number: 1,
        title: "Package manifest",
        body: "Defines public entry points and build scripts.",
      },
      {
        id: "c2",
        anchor: tree.rows.index.anchorBlock,
        number: 2,
        title: "Public exports",
        body: "Re-exports the core authoring surface.",
      },
    ], { x: tree.block.bounds.right + 72, y: tree.block.bounds.top });

    expect(rail.connectors).toHaveLength(2);
    // Connectors should be clean 2-point straight horizontal arrows with native bindings
    for (const arrow of rail.connectors) {
      expect((arrow.points as unknown[]).length).toBe(2);
      expect(arrow.startBinding).toBeTruthy();
      expect(arrow.endBinding).toBeTruthy();
    }
    expect(() => assertNativeBindings(scene.elements)).not.toThrow();
  });

  it("wraps indentedTree in windowFrame with proper z-order and height-equalized arrow-free calloutRail", () => {
    const scene = new Scene({ style: "handwritten", seed: 104 });
    const tree = layout.indentedTree(scene, {
      id: "root",
      name: "repo/",
      kind: "folder",
      children: [
        { id: "a", name: "package.json", kind: "file", badge: 1 },
        { id: "src", name: "src/", kind: "folder", children: [
          { id: "idx", name: "index.ts", kind: "file" },
          { id: "lay", name: "layout.ts", kind: "file" },
        ] },
        { id: "b", name: "README.md", kind: "file", badge: 2 },
      ],
    }, { framed: false, highlightStyle: "band" });

    const win = layout.windowFrame(scene, tree.block, {
      x: 40,
      y: 90,
      title: "Repository Explorer",
      chip: "repo/",
    });

    const outerIdx = scene.elements.indexOf(win.bindingTarget!);
    const firstRowIdx = scene.elements.indexOf(tree.rows.a.block.elements[0]);
    expect(outerIdx).toBeGreaterThanOrEqual(0);
    expect(outerIdx).toBeLessThan(firstRowIdx);

    const rail = layout.calloutRail(scene, [
      { number: 1, title: "Manifest", path: "package.json", body: "Package scripts and exports." },
      { number: 2, title: "Overview", path: "README.md", body: "Quickstart guide and links." },
    ], {
      x: win.bounds.right + 32,
      y: win.bounds.top,
      connect: false,
      targetHeight: win.bounds.height,
    });

    expect(rail.connectors).toHaveLength(0);
    expect(Math.abs(rail.block.bounds.bottom - win.bounds.bottom)).toBeLessThanOrEqual(2);
  });

  it("snaps near-collinear connectRouted ports to a 2-point straight arrow", () => {
    const scene = new Scene({ style: "handwritten", seed: 105 });
    const aRect = scene.rect(20, 100, 100, 40);
    const bRect = scene.rect(220, 100.8, 100, 40);
    const a = new layout.PlacedBlock([aRect], layout.Bounds ? new layout.Bounds(20, 100, 100, 40) : aRect as never).withBindingTarget(aRect);
    const b = new layout.PlacedBlock([bRect], new layout.Bounds(220, 100.8, 100, 40)).withBindingTarget(bRect);
    const routed = layout.connectRouted(scene, a, b, { from: "right", to: "left", dashed: true, bindings: true });
    expect(routed.points).toHaveLength(2);
    expect(() => assertNativeBindings(scene.elements)).not.toThrow();
  });

  it("keeps grandchild bounds synchronized when wrapping nested layout.section containers", () => {
    const scene = new Scene({ style: "handwritten", seed: 106 });
    const chipRect = scene.rect(0, 0, 140, 44, { color: "#1d4ed8", backgroundColor: "#ffffff" });
    const chip = new layout.PlacedBlock([chipRect], new layout.Bounds(0, 0, 140, 44)).withBindingTarget(chipRect);
    const inner = layout.section(scene, { title: "Billing", x: 0, y: 0, children: [chip], group: false });
    layout.section(scene, { title: "Commerce", x: 60, y: 80, children: [inner], group: false });

    const externalRect = scene.rect(420, chip.bounds.top, 140, 44, { color: "#475569", backgroundColor: "#ffffff" });
    const external = new layout.PlacedBlock([externalRect], new layout.Bounds(420, chip.bounds.top, 140, 44)).withBindingTarget(externalRect);

    expect(chip.bounds.x).toBe(chipRect.x);
    expect(chip.bounds.y).toBe(chipRect.y);
    const routed = layout.connectRouted(scene, chip, external, { from: "right", to: "left", bindings: true });
    expect(routed.points).toHaveLength(2);
    expect(() => assertNativeBindings(scene.elements)).not.toThrow();
  });

  it("aligns horizontalTree right-hand sidecars in a clean non-overlapping vertical rail", () => {
    const scene = new Scene({ style: "handwritten", seed: 107 });
    const diagram = layout.horizontalTree(scene, {
      root: {
        id: "root",
        title: "Platform",
        iconId: "multi_agent_orchestrator",
        children: [
          { id: "a", title: "Ingest", iconId: "api_connector" },
          { id: "b", title: "Index", iconId: "rag_retriever" },
          { id: "c", title: "Serve", iconId: "function_router" },
        ],
      },
      sidecars: [
        { id: "s1", attachTo: "a", side: "right", title: "Note 1", bullets: ["Validates incoming webhook payloads cleanly."] },
        { id: "s2", attachTo: "b", side: "right", title: "Note 2", bullets: ["Builds searchable vector chunks."] },
        { id: "s3", attachTo: "c", side: "right", title: "Note 3", bullets: ["Routes queries with low latency."] },
      ],
    }, { x: 40, y: 120, reservedTopBand: 100 });

    const s1 = diagram.sidecars.s1.bounds;
    const s2 = diagram.sidecars.s2.bounds;
    const s3 = diagram.sidecars.s3.bounds;
    // Aligned vertically (zero horizontal stair-step)
    expect(s1.left).toBe(s2.left);
    expect(s2.left).toBe(s3.left);
    // Strictly non-overlapping in Y
    expect(s2.top).toBeGreaterThanOrEqual(s1.bottom + 10);
    expect(s3.top).toBeGreaterThanOrEqual(s2.bottom + 10);
    // Soft rounded bends on outer horizontalTree forks by default (> 2 points)
    expect((diagram.primaryEdges[0].arrow.points as unknown[]).length).toBeGreaterThan(2);
    expect((diagram.primaryEdges[2].arrow.points as unknown[]).length).toBeGreaterThan(2);
  });

  it("uses soft rounded bends by default in connect, indentedTree, and tree forks", () => {
    const scene = new Scene({ style: "handwritten", seed: 108 });
    const aRect = scene.rect(20, 20, 100, 40);
    const bRect = scene.rect(220, 140, 100, 40);
    const a = new layout.PlacedBlock([aRect], new layout.Bounds(20, 20, 100, 40)).withBindingTarget(aRect);
    const b = new layout.PlacedBlock([bRect], new layout.Bounds(220, 140, 100, 40)).withBindingTarget(bRect);
    const softOrtho = layout.connect(scene, a, b, { from: "right", to: "left", path: "orthogonal" });
    const sharpOrtho = layout.connect(scene, a, b, { from: "right", to: "left", path: "orthogonal", cornerRadius: 0 });
    expect((softOrtho.points as unknown[]).length).toBeGreaterThan(4);
    expect((sharpOrtho.points as unknown[]).length).toBe(4);

    const treeScene = new Scene({ style: "handwritten", seed: 109 });
    layout.indentedTree(treeScene, {
      id: "root",
      name: "app/",
      kind: "folder",
      children: [
        { id: "a", name: "a.ts", kind: "file" },
        { id: "b", name: "b.ts", kind: "file" },
      ],
    }, { x: 20, y: 20 });
    const curvedBranches = treeScene.elements.filter(
      (el) => el.type === "line" && Array.isArray(el.points) && el.points.length > 2,
    );
    expect(curvedBranches.length).toBeGreaterThanOrEqual(2);
  });
});
