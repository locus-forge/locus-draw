import { describe, expect, it } from "vitest";
import {
  Scene,
  assertNativeBindings,
  bindingsFromTree,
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

  it("isolates HTML bindings across multiple indentedTree and calloutRail instances via idPrefix", () => {
    const scene = new Scene({ style: "handwritten", seed: 111 });
    const repoTree = layout.indentedTree(scene, {
      name: "repo/",
      kind: "folder",
      children: [
        { id: "cfg", name: "locus.draw.json", kind: "file", highlighted: true },
      ],
    }, { x: 20, y: 20, idPrefix: "repo" });

    const homeTree = layout.indentedTree(scene, {
      name: "~/.locus-draw/",
      kind: "folder",
      children: [
        { id: "cfg", name: "settings.json", kind: "file", highlighted: true },
      ],
    }, { x: 20, y: 220, idPrefix: "home:" });

    // Local lookup keys stay unprefixed while semantic row.id carries the normalized prefix.
    expect(repoTree.rows.root.id).toBe("repo:root");
    expect(repoTree.rows.cfg.id).toBe("repo:cfg");
    expect(homeTree.rows.root.id).toBe("home:root");
    expect(homeTree.rows.cfg.id).toBe("home:cfg");

    const repoRail = layout.calloutRail(scene, [
      { anchor: repoTree.rows.cfg.anchorBlock, number: 1, title: "Project config", body: "Overrides defaults." },
    ], { x: 340, y: 20, idPrefix: "repo-notes" });
    const homeRail = layout.calloutRail(scene, [
      { anchor: homeTree.rows.cfg.anchorBlock, number: 1, title: "User config", body: "Personal defaults." },
    ], { x: 340, y: 220, idPrefix: "home-notes" });

    expect(repoRail.cards["1"]).toBeDefined();
    expect(homeRail.cards["1"]).toBeDefined();

    const details = [
      { target: { kind: "node" as const, id: repoTree.rows.cfg.id }, summary: "Repo config" },
      { target: { kind: "node" as const, id: homeTree.rows.cfg.id }, summary: "Home config" },
      { target: { kind: "area" as const, id: "repo-notes:1" }, summary: "Repo note" },
      { target: { kind: "area" as const, id: "home-notes:1" }, summary: "Home note" },
    ];
    const explicitBindings = [...bindingsFromTree(repoTree), ...bindingsFromTree(homeTree)];
    for (const opts of [{ details }, { details, bindings: explicitBindings }]) {
      const { artifact, diagnostics } = scene.renderHtml(opts);
      expect(diagnostics).toEqual([]);
      const objects = artifact.pages[0].objects;
      expect(objects["node:repo:cfg"].summary).toBe("Repo config");
      expect(objects["node:home:cfg"].summary).toBe("Home config");
      expect(objects["area:repo-notes:1"].summary).toBe("Repo note");
      expect(objects["area:home-notes:1"].summary).toBe("Home note");
    }
    expect(() => assertNativeBindings(scene.elements, { requireBoundArrows: true })).not.toThrow();
  });

  it("grows calloutRail header height for multi-line titles beside path pills, stacks tight pills, and rejects duplicate keys", () => {
    const scene = new Scene({ style: "handwritten", seed: 112 });
    const rail = layout.calloutRail(scene, [
      {
        id: "user",
        number: 1,
        title: "User fallback layer",
        path: "~/.locus-draw/settings.json",
        body: "Supplies fallback style and personal library.json packs.",
      },
    ], { x: 20, y: 20, width: 340, connect: false });

    const texts = rail.cards.user.elements.filter((el) => el.type === "text");
    const titleEl = texts.find((el) => String(el.text).includes("User"));
    const bodyEl = texts.find((el) => String(el.text).includes("Supplies"));
    const pillRect = rail.cards.user.elements.find(
      (el) => el.type === "rectangle" && el !== rail.cards.user.bindingTarget,
    );
    expect(titleEl).toBeDefined();
    expect(bodyEl).toBeDefined();
    expect(pillRect).toBeDefined();
    // Either side-by-side with horizontal gap >= 8px OR stacked vertically without overlap
    const horizontallySeparated = Number(titleEl!.x) + Number(titleEl!.width) <= Number(pillRect!.x) - 8;
    const verticallySeparated = Number(titleEl!.y) + Number(titleEl!.height) <= Number(pillRect!.y) - 4;
    expect(horizontallySeparated || verticallySeparated).toBe(true);
    expect(Number(titleEl!.y) + Number(titleEl!.height)).toBeLessThanOrEqual(Number(bodyEl!.y) - 4);
    expect(Number(pillRect!.y) + Number(pillRect!.height)).toBeLessThanOrEqual(Number(bodyEl!.y) - 4);
    expect(Number(bodyEl!.y) + Number(bodyEl!.height)).toBeLessThanOrEqual(rail.cards.user.bounds.bottom);

    // Narrow 280 px card stacks long path pills cleanly inside card horizontal bounds (reclaiming badge column + clamping shrunk single-line and multiline paths).
    const narrowRail = layout.calloutRail(scene, [
      {
        id: "narrow",
        number: 1,
        title: "User fallback layer",
        path: "~/.locus-draw/settings.defaults.json",
        body: "Supplies fallback style and personal packs.",
      },
      {
        id: "shrunk",
        number: 2,
        title: "Shrunk single line",
        path: "~/.locus-draw/settings.defaults.v1.json",
        body: "Fits clamped width without recalculation overflow.",
      },
      {
        id: "ultralong",
        number: 3,
        title: "Deep nested path",
        path: "~/.locus-draw/libraries/team-shared/configs/settings.defaults.override.json",
        body: "Wraps cleanly inside card width.",
      },
    ], { x: 400, y: 20, width: 280, connect: false, idPrefix: "narrow" });
    for (const key of ["narrow", "shrunk", "ultralong"] as const) {
      const card = narrowRail.cards[key];
      const pillRect = card.elements.find((el) => el.type === "rectangle" && el !== card.bindingTarget)!;
      const bodyEl = card.elements.find((el) => el.type === "text" && (
        String(el.text).includes("Supplies")
        || String(el.text).includes("Fits clamped")
        || String(el.text).includes("Wraps")
      ))!;
      const titleEl = card.elements.find((el) => el.type === "text" && (
        String(el.text).includes("User")
        || String(el.text).includes("Shrunk")
        || String(el.text).includes("Deep")
      ))!;
      expect(Number(pillRect.x)).toBeGreaterThanOrEqual(card.bounds.left + 16);
      expect(Number(pillRect.x) + Number(pillRect.width)).toBeLessThanOrEqual(card.bounds.right - 16);
      expect(Number(pillRect.y)).toBeGreaterThanOrEqual(Number(titleEl.y) + Number(titleEl.height) + 4);
      expect(Number(bodyEl.y)).toBeGreaterThanOrEqual(Number(pillRect.y) + Number(pillRect.height) + 4);
      expect(Number(bodyEl.y) + Number(bodyEl.height)).toBeLessThanOrEqual(card.bounds.bottom);
    }

    // Duplicate local item keys fail fast instead of overwriting cards or producing duplicate bindings.
    expect(() => layout.calloutRail(scene, [
      { id: "dup", title: "First", body: "One." },
      { id: "dup", title: "Second", body: "Two." },
    ], { x: 20, y: 400, connect: false, idPrefix: "dup-check" })).toThrow(/Duplicate calloutRail item key 'dup'/);

    // Standard windowFrame keeps inline title strictly left of chip.
    const contentRect = scene.rect(0, 0, 320, 60);
    const content = new layout.PlacedBlock([contentRect], new layout.Bounds(0, 0, 320, 60));
    const win = layout.windowFrame(scene, content, {
      x: 20,
      y: 260,
      width: 360,
      title: "Draw Profile Precedence",
      chip: "JSON config",
      trafficLights: false,
    });
    const winTitle = win.elements.find((el) => el.type === "text" && el.text === "Draw Profile Precedence")!;
    const chipRect = win.elements.find((el) => el.type === "rectangle" && el !== win.bindingTarget && el !== contentRect)!;
    expect(Number(winTitle.x) + Number(winTitle.width)).toBeLessThanOrEqual(Number(chipRect.x) - 8);

    // Very narrow 200 px windowFrame with wide chip + traffic lights + short titleBarHeight keeps dots, chip, title, and divider strictly non-overlapping.
    const tightRect = scene.rect(0, 0, 160, 50);
    const tightContent = new layout.PlacedBlock([tightRect], new layout.Bounds(0, 0, 160, 50));
    const tightWin = layout.windowFrame(scene, tightContent, {
      x: 420,
      y: 260,
      width: 200,
      titleBarHeight: 18,
      title: "Draw Profile Precedence",
      chip: "JSON configuration",
      trafficLights: true,
    });
    const tightTitle = tightWin.elements.find((el) => el.type === "text" && String(el.text).includes("Draw"))!;
    const tightChip = tightWin.elements.find((el) => el.type === "rectangle" && el !== tightWin.bindingTarget && el !== tightRect)!;
    const tightDots = tightWin.elements.filter((el) => el.type === "ellipse");
    const tightDivider = tightWin.elements.find((el) => el.type === "line")!;
    const dotsBottom = Math.max(...tightDots.map((d) => Number(d.y) + Number(d.height)));
    expect(Number(tightChip.x)).toBeGreaterThanOrEqual(tightWin.bounds.left + 16);
    expect(Number(tightChip.x) + Number(tightChip.width)).toBeLessThanOrEqual(tightWin.bounds.right - 16);
    expect(Number(tightChip.y)).toBeGreaterThanOrEqual(dotsBottom);
    expect(Number(tightTitle.y)).toBeGreaterThanOrEqual(Number(tightChip.y) + Number(tightChip.height) + 4);
    expect(Number(tightTitle.y) + Number(tightTitle.height)).toBeLessThanOrEqual(Number(tightDivider.y));
    expect(Number(tightRect.y)).toBeGreaterThan(Number(tightDivider.y));

    // Short titleBarHeight with inline chip still reserves vertical room for chip above stacked title.
    const shortBarRect = scene.rect(0, 0, 180, 40);
    const shortBarContent = new layout.PlacedBlock([shortBarRect], new layout.Bounds(0, 0, 180, 40));
    const shortBarWin = layout.windowFrame(scene, shortBarContent, {
      x: 700,
      y: 260,
      width: 210,
      titleBarHeight: 18,
      title: "Very Long Window Header Title",
      chip: "cfg",
      trafficLights: true,
    });
    const shortTitle = shortBarWin.elements.find((el) => el.type === "text" && String(el.text).includes("Very"))!;
    const shortChip = shortBarWin.elements.find((el) => el.type === "rectangle" && el !== shortBarWin.bindingTarget && el !== shortBarRect)!;
    expect(Number(shortChip.y)).toBeGreaterThanOrEqual(shortBarWin.bounds.top);
    expect(Number(shortTitle.y)).toBeGreaterThanOrEqual(Number(shortChip.y) + Number(shortChip.height));

    // Clamped single-line chip in a 173 px window stays strictly inside inner horizontal padding.
    const clampedRect = scene.rect(0, 0, 140, 40);
    const clampedContent = new layout.PlacedBlock([clampedRect], new layout.Bounds(0, 0, 140, 40));
    const clampedWin = layout.windowFrame(scene, clampedContent, {
      x: 960,
      y: 260,
      width: 173,
      title: "Config",
      chip: "JSON configuration",
      trafficLights: true,
    });
    const clampedChip = clampedWin.elements.find((el) => el.type === "rectangle" && el !== clampedWin.bindingTarget && el !== clampedRect)!;
    expect(Number(clampedChip.x)).toBeGreaterThanOrEqual(clampedWin.bounds.left + 16);
    expect(Number(clampedChip.x) + Number(clampedChip.width)).toBeLessThanOrEqual(clampedWin.bounds.right - 16);

    // Explicit multiline chip measures full height regardless of width and stays strictly above stacked title.
    const multiRect = scene.rect(0, 0, 160, 40);
    const multiContent = new layout.PlacedBlock([multiRect], new layout.Bounds(0, 0, 160, 40));
    const multiWin = layout.windowFrame(scene, multiContent, {
      x: 1180,
      y: 260,
      width: 200,
      title: "Draw Profile",
      chip: "JSON configuration\nLocal\nOverride",
      trafficLights: true,
    });
    const multiChipRect = multiWin.elements.find((el) => el.type === "rectangle" && el !== multiWin.bindingTarget && el !== multiRect)!;
    const multiChipText = multiWin.elements.find((el) => el.type === "text" && String(el.text).includes("Override"))!;
    const multiTitle = multiWin.elements.find((el) => el.type === "text" && String(el.text).includes("Draw Profile"))!;
    const multiDivider = multiWin.elements.find((el) => el.type === "line")!;
    expect(Number(multiChipRect.height)).toBeGreaterThanOrEqual(Number(multiChipText.height));
    expect(Number(multiChipRect.x) + Number(multiChipRect.width)).toBeLessThanOrEqual(multiWin.bounds.right - 16);
    expect(Number(multiTitle.y)).toBeGreaterThanOrEqual(Number(multiChipRect.y) + Number(multiChipRect.height) + 4);
    expect(Number(multiTitle.y) + Number(multiTitle.height)).toBeLessThanOrEqual(Number(multiDivider.y));

    // Short multiline labels stay optically centered inside both calloutRail path pills and windowFrame chips.
    const shortRail = layout.calloutRail(scene, [
      { id: "short", title: "Tiny pill", path: "i\nj", body: "Centered multiline pill." },
    ], { x: 1420, y: 20, width: 280, connect: false, idPrefix: "short-multi" });
    const shortPillRect = shortRail.cards.short.elements.find((el) => el.type === "rectangle" && el !== shortRail.cards.short.bindingTarget)!;
    const shortPillText = shortRail.cards.short.elements.find((el) => el.type === "text" && el.text === "i\nj")!;
    expect(Number(shortPillText.x) + Number(shortPillText.width) / 2).toBeCloseTo(
      Number(shortPillRect.x) + Number(shortPillRect.width) / 2,
    );

    const shortChipContentRect = scene.rect(0, 0, 160, 40);
    const shortChipContent = new layout.PlacedBlock([shortChipContentRect], new layout.Bounds(0, 0, 160, 40));
    const shortChipWin = layout.windowFrame(scene, shortChipContent, {
      x: 1420,
      y: 260,
      width: 220,
      title: "Short Chip",
      chip: "i\nj",
      trafficLights: true,
    });
    const tinyChipRect = shortChipWin.elements.find((el) => el.type === "rectangle" && el !== shortChipWin.bindingTarget && el !== shortChipContentRect)!;
    const tinyChipText = shortChipWin.elements.find((el) => el.type === "text" && el.text === "i\nj")!;
    expect(Number(tinyChipText.x) + Number(tinyChipText.width) / 2).toBeCloseTo(
      Number(tinyChipRect.x) + Number(tinyChipRect.width) / 2,
    );
  });
});
