import { describe, expect, it } from "vitest";
import {
  AssetRegistry,
  Bounds,
  PlacedBlock,
  SCENE_EPOCH,
  Scene,
  assertNativeBindings,
  boundsFor,
  layout,
  nodeCard,
  translate,
  validateDiagram,
  type PlacedModule,
} from "../../src/index.js";
import { getBlockSemanticMeta } from "../../src/authoring/htmlMeta.js";

function framedCard(scene: Scene, x: number, y: number, w: number, h: number, label: string): PlacedBlock {
  const frame = scene.rect(x, y, w, h, { strokeWidth: 1 });
  const text = scene.text(x + 12, y + 12, label, { size: 15, width: w - 24 });
  return scene.group([frame, text]).withBindingTarget(frame);
}

describe("bounds alignment and translation", () => {
  it("aligns PlacedBlock in place, preserving identity, native bindings, and semantic metadata across all align helpers", () => {
    const scene = new Scene({ seed: 101, now: SCENE_EPOCH });
    const source = framedCard(scene, 20, 30, 140, 70, "Source")
      .withSemanticId({ kind: "node", id: "src-node", title: "Source Node" });
    const anchor = framedCard(scene, 420, 260, 140, 70, "Anchor")
      .withSemanticId({ kind: "node", id: "dst-node", title: "Anchor Node" });

    expect(layout.alignLeft(source, 80)).toBe(source);
    expect(source.bounds.left).toBeCloseTo(80);
    expect(boundsFor(source.elements).left).toBeCloseTo(80);

    expect(layout.alignRight(source, 260)).toBe(source);
    expect(source.bounds.right).toBeCloseTo(260);
    expect(boundsFor(source.elements).right).toBeCloseTo(260);

    expect(layout.alignCenter(source, 200)).toBe(source);
    expect(source.bounds.centerX).toBeCloseTo(200);
    expect(boundsFor(source.elements).centerX).toBeCloseTo(200);

    expect(layout.alignTop(source, 90)).toBe(source);
    expect(source.bounds.top).toBeCloseTo(90);
    expect(boundsFor(source.elements).top).toBeCloseTo(90);

    expect(layout.alignBottom(source, 210)).toBe(source);
    expect(source.bounds.bottom).toBeCloseTo(210);
    expect(boundsFor(source.elements).bottom).toBeCloseTo(210);

    expect(layout.alignMiddle(source, 160)).toBe(source);
    expect(source.bounds.centerY).toBeCloseTo(160);
    expect(boundsFor(source.elements).centerY).toBeCloseTo(160);

    expect(layout.centerIn(source, new Bounds(40, 60, 200, 160))).toBe(source);
    expect(source.bounds.centerX).toBeCloseTo(140);
    expect(source.bounds.centerY).toBeCloseTo(140);
    expect(boundsFor(source.elements).left).toBeCloseTo(source.bounds.left);
    expect(boundsFor(source.elements).top).toBeCloseTo(source.bounds.top);

    const routed = layout.connectRouted(scene, source, anchor, { bindings: true });
    expect(routed.arrow.startBinding).toBeDefined();
    expect(routed.arrow.endBinding).toBeDefined();
    expect(() => assertNativeBindings(scene.elements)).not.toThrow();

    expect(getBlockSemanticMeta(source)).toEqual({
      kind: "node",
      id: "src-node",
      title: "Source Node",
    });
    const rendered = scene.renderHtml({ title: "Aligned Block" });
    const objects = Object.values(rendered.artifact.pages[0].objects);
    expect(objects.some((obj) => obj.id === "src-node" && obj.title === "Source Node")).toBe(true);
    expect(objects.some((obj) => obj.id === "dst-node" && obj.title === "Anchor Node")).toBe(true);
  });

  it("aligns GroupBlock in place, updates child bounds, and supports routed native bindings and HTML metadata", () => {
    const scene = new Scene({ seed: 102, now: SCENE_EPOCH });
    const leftChild = framedCard(scene, 0, 0, 120, 60, "Left")
      .withSemanticId({ kind: "node", id: "child-left", title: "Left Child" });
    const rightChild = framedCard(scene, 0, 0, 120, 60, "Right")
      .withSemanticId({ kind: "node", id: "child-right", title: "Right Child" });

    const childrenRow = layout.row({ left: leftChild, right: rightChild }, { x: 20, y: 20, gap: 20 });
    const outerFrame = scene.rect(
      childrenRow.bounds.left,
      childrenRow.bounds.top,
      childrenRow.bounds.width,
      childrenRow.bounds.height,
      { strokeWidth: 1 },
    );
    const frameBlock = new PlacedBlock([outerFrame], boundsFor([outerFrame]));
    const composite = layout.group({ frame: frameBlock, left: leftChild, right: rightChild })
      .withBindingTarget(outerFrame)
      .withSemanticId({ kind: "area", id: "group-area", title: "Composite Group" });

    const sink = framedCard(scene, 560, 260, 140, 70, "Sink")
      .withSemanticId({ kind: "node", id: "sink", title: "Sink" });

    const aligned = layout.alignLeft(composite, 120);
    expect(aligned).toBe(composite);
    expect(layout.alignTop(composite, 150)).toBe(composite);

    // Group bounds and every child block bounds stay synchronized with the moved elements.
    expect(composite.bounds.left).toBeCloseTo(120);
    expect(composite.bounds.top).toBeCloseTo(150);
    expect(leftChild.bounds.left).toBeCloseTo(120);
    expect(leftChild.bounds.top).toBeCloseTo(150);
    expect(rightChild.bounds.left).toBeCloseTo(260);
    expect(rightChild.bounds.top).toBeCloseTo(150);
    expect(boundsFor(leftChild.elements).left).toBeCloseTo(120);
    expect(boundsFor(rightChild.elements).left).toBeCloseTo(260);
    expect(Number(outerFrame.x)).toBeCloseTo(120);
    expect(Number(outerFrame.y)).toBeCloseTo(150);

    // Native routed bindings succeed from both the original GroupBlock handle and original child handle.
    const groupEdge = layout.connectRouted(scene, composite, sink, { bindings: true });
    const childEdge = layout.connectRouted(scene, rightChild, sink, { bindings: true });
    expect(groupEdge.arrow.startBinding).toBeDefined();
    expect(childEdge.arrow.startBinding).toBeDefined();
    expect(() => assertNativeBindings(scene.elements)).not.toThrow();

    expect(getBlockSemanticMeta(aligned)).toEqual({
      kind: "area",
      id: "group-area",
      title: "Composite Group",
    });
    const rendered = scene.renderHtml({ title: "Aligned Group" });
    const objects = Object.values(rendered.artifact.pages[0].objects);
    expect(objects.some((obj) => obj.id === "group-area" && obj.title === "Composite Group")).toBe(true);
    expect(objects.some((obj) => obj.id === "child-left")).toBe(true);
    expect(objects.some((obj) => obj.id === "child-right")).toBe(true);
  });

  it("refreshes nested IndentedTreeBlock row geometry (including separate highlighted anchorBlock) when a containing section is aligned or translated", () => {
    const scene = new Scene({ seed: 103, now: SCENE_EPOCH });
    const tree = layout.indentedTree(
      scene,
      {
        id: "root",
        name: "src",
        kind: "folder",
        children: [
          { id: "a", name: "bounds.ts", kind: "file", highlighted: true },
          { id: "b", name: "quality.ts", kind: "file" },
        ],
      },
      { x: 40, y: 60 },
    );
    expect(tree.rows.a.anchorBlock).not.toBe(tree.rows.a.block);

    const container = layout.section(scene, {
      title: "Files",
      x: 20,
      y: 20,
      children: [tree.block],
    });

    const initialRowTop = tree.rows.a.bounds.top;
    const initialRowLeft = tree.rows.a.bounds.left;
    const initialAnchorLeft = tree.rows.a.anchorBlock.bounds.left;
    const initialAnchorTop = tree.rows.a.anchorBlock.bounds.top;
    const initialCenterY = tree.rows.a.centerY;
    const dx = 180 - container.bounds.left;

    expect(layout.alignLeft(container, 180)).toBe(container);
    expect(container.bounds.left).toBeCloseTo(180);
    expect(tree.block.bounds.left).toBeCloseTo(boundsFor(tree.block.elements).left);
    expect(tree.rows.a.bounds.left).toBeCloseTo(initialRowLeft + dx);
    expect(tree.rows.a.block.bounds.left).toBeCloseTo(boundsFor(tree.rows.a.block.elements).left);
    expect(tree.rows.a.anchorBlock.bounds.left).toBeCloseTo(initialAnchorLeft + dx);
    expect(tree.rows.a.anchorBlock.bounds.left).toBeCloseTo(boundsFor(tree.rows.a.anchorBlock.elements).left);
    expect(tree.rows.a.bounds.top).toBeCloseTo(initialRowTop);
    expect(tree.rows.a.anchorBlock.bounds.top).toBeCloseTo(initialAnchorTop);
    expect(tree.rows.a.centerY).toBeCloseTo(initialCenterY);

    // Direct translate(container, dx, dy) also dispatches through ContainerBlock without double-moving.
    translate(container, 15, 35);
    expect(tree.rows.a.bounds.left).toBeCloseTo(initialRowLeft + dx + 15);
    expect(tree.rows.a.bounds.top).toBeCloseTo(initialRowTop + 35);
    expect(tree.rows.a.anchorBlock.bounds.left).toBeCloseTo(initialAnchorLeft + dx + 15);
    expect(tree.rows.a.anchorBlock.bounds.top).toBeCloseTo(initialAnchorTop + 35);
    expect(tree.rows.a.centerY).toBeCloseTo(initialCenterY + 35);
    expect(tree.rows.a.block.bounds.top).toBeCloseTo(boundsFor(tree.rows.a.block.elements).top);
  });

  it("refreshes highlighted IndentedTreeBlock row anchors when wrapped in windowFrame and aligned or translated", () => {
    const scene = new Scene({ seed: 106, now: SCENE_EPOCH });
    const tree = layout.indentedTree(
      scene,
      {
        id: "root",
        name: "src",
        kind: "folder",
        children: [
          { id: "a", name: "bounds.ts", kind: "file", highlighted: true },
          { id: "b", name: "quality.ts", kind: "file" },
        ],
      },
      { x: 40, y: 60 },
    );
    expect(tree.rows.a.anchorBlock).not.toBe(tree.rows.a.block);

    const frame = layout.windowFrame(scene, tree.block, { title: "Workspace" });
    const initialTop = frame.bounds.top;
    const initialAnchorTop = tree.rows.a.anchorBlock.bounds.top;
    const initialCenterY = tree.rows.a.centerY;

    expect(layout.alignTop(frame, initialTop + 100)).toBe(frame);
    expect(frame.bounds.top).toBeCloseTo(initialTop + 100);
    expect(tree.block.bounds.top).toBeCloseTo(boundsFor(tree.block.elements).top);
    expect(tree.rows.a.anchorBlock.bounds.top).toBeCloseTo(initialAnchorTop + 100);
    expect(tree.rows.a.anchorBlock.bounds.top).toBeCloseTo(boundsFor(tree.rows.a.anchorBlock.elements).top);
    expect(tree.rows.a.centerY).toBeCloseTo(initialCenterY + 100);
    expect(tree.rows.a.centerY).toBeCloseTo(boundsFor(tree.rows.a.anchorBlock.elements).centerY);

    // Also works when windowFrame is nested inside a section and moved via translate().
    const wrapped = layout.section(scene, { title: "Outer", x: 0, y: 0, children: [frame] });
    const afterSectionCenterY = tree.rows.a.centerY;
    translate(wrapped, 25, 40);
    expect(tree.rows.a.centerY).toBeCloseTo(afterSectionCenterY + 40);
    expect(tree.rows.a.centerY).toBeCloseTo(boundsFor(tree.rows.a.anchorBlock.elements).centerY);
  });

  it("does not break translation or section refresh when GroupBlock child names shadow method names", () => {
    const scene = new Scene({ seed: 107, now: SCENE_EPOCH });
    const first = framedCard(scene, 10, 20, 100, 50, "Translated");
    const second = framedCard(scene, 130, 20, 100, 50, "Refresh");
    const shadowed = layout.group({ translated: first, refreshBounds: second });

    expect(() => translate(shadowed, 20, 30)).not.toThrow();
    expect(first.bounds.left).toBeCloseTo(30);
    expect(second.bounds.top).toBeCloseTo(50);

    expect(layout.alignLeft(shadowed, 100)).toBe(shadowed);
    expect(first.bounds.left).toBeCloseTo(100);
    expect(second.bounds.left).toBeCloseTo(220);

    const sec = layout.section(scene, { title: "Shadow Safe", x: 10, y: 10, children: [shadowed] });
    expect(layout.alignTop(sec, 200)).toBe(sec);
    expect(first.bounds.top).toBeCloseTo(boundsFor(first.elements).top);
    expect(second.bounds.top).toBeCloseTo(boundsFor(second.elements).top);

    // windowFrame also dispatches through [TRANSLATE_BLOCK] when shifting shadowed content.
    const wfFirst = framedCard(scene, 0, 0, 100, 50, "WF Translated");
    const wfSecond = framedCard(scene, 120, 0, 100, 50, "WF Sibling");
    const wfShadowed = layout.group({ translated: wfFirst, sibling: wfSecond });
    const win = layout.windowFrame(scene, wfShadowed, { x: 400, y: 80, title: "Window Shadow Safe" });
    expect(wfFirst.bounds.left).toBeCloseTo(boundsFor(wfFirst.elements).left);
    expect(wfFirst.bounds.top).toBeCloseTo(boundsFor(wfFirst.elements).top);
    expect(wfSecond.bounds.left).toBeCloseTo(boundsFor(wfSecond.elements).left);
    translate(win, 30, 45);
    expect(wfFirst.bounds.left).toBeCloseTo(boundsFor(wfFirst.elements).left);
    expect(wfFirst.bounds.top).toBeCloseTo(boundsFor(wfFirst.elements).top);
  });

  it("refreshes CalloutRailBlock card bounds after translate, align, section, and windowFrame so native bindings stay valid", () => {
    const scene = new Scene({ style: "handwritten", seed: 108, now: SCENE_EPOCH });
    const rail = layout.calloutRail(scene, [
      { id: "cfg", number: 1, title: "Config", body: "Controls method and style defaults." },
      { id: "ctx", number: 2, title: "Context", body: "Defines branch and review policy." },
    ], { x: 0, y: 0, connect: false, idPrefix: "notes" });

    translate(rail.block, 60, 40);
    expect(rail.cards.cfg.bounds.left).toBeCloseTo(boundsFor([rail.cards.cfg.bindingTarget!]).left);
    expect(rail.cards.ctx.bounds.top).toBeCloseTo(boundsFor([rail.cards.ctx.bindingTarget!]).top);

    const wrapped = layout.section(scene, { title: "Callouts", x: 100, y: 120, children: [rail.block] });
    layout.alignLeft(wrapped, 140);
    expect(rail.cards.cfg.bounds.left).toBeCloseTo(boundsFor([rail.cards.cfg.bindingTarget!]).left);
    expect(rail.cards.cfg.bounds.top).toBeCloseTo(boundsFor([rail.cards.cfg.bindingTarget!]).top);

    const sheet = framedCard(scene, rail.cards.cfg.bounds.right + 120, rail.cards.cfg.bounds.top, 200, 80, "Sheet");
    const routed = layout.connectRouted(scene, rail.cards.cfg, sheet, {
      from: "right",
      to: "left",
      bindings: true,
    });
    expect(routed.arrow.startBinding).toBeTruthy();
    expect(routed.arrow.endBinding).toBeTruthy();
    expect(() => assertNativeBindings(scene.elements, { requireBoundArrows: true })).not.toThrow();

    // windowFrame wrapping a CalloutRailBlock also keeps card bounds synchronized.
    const rail2 = layout.calloutRail(scene, [
      { id: "solo", title: "Solo note", body: "Moved inside windowFrame." },
    ], { x: 0, y: 0, connect: false, idPrefix: "notes2" });
    const win = layout.windowFrame(scene, rail2.block, { x: 700, y: 120, title: "Notes" });
    translate(win, 20, 30);
    expect(rail2.cards.solo.bounds.left).toBeCloseTo(boundsFor([rail2.cards.solo.bindingTarget!]).left);
    expect(rail2.cards.solo.bounds.top).toBeCloseTo(boundsFor([rail2.cards.solo.bindingTarget!]).top);
  });

  it("keeps PlacedNodeCard bounds and anchors live across block moves so validateDiagram({ cards }) stays green", () => {
    const scene = new Scene({ style: "handwritten", seed: 109, now: SCENE_EPOCH });
    const card = nodeCard(scene, {
      id: "svc",
      title: "Billing Service",
      bullets: ["Validates invoices", "Writes immutable receipts"],
      x: 0,
      y: 0,
      ports: { outHigh: { side: "right", slot: 0.25 } },
    });

    const initialLeft = card.bounds.left;
    const initialAnchor = card.anchors.outHigh;
    expect(card.anchors).toBe(card.anchors);

    translate(card.block, 120, 80);
    expect(card.bounds.left).toBeCloseTo(initialLeft + 120);
    expect(card.bounds.top).toBeCloseTo(80);
    expect(card.anchors.right[0]).toBeCloseTo(card.block.bounds.right);
    expect(card.anchors.outHigh[0]).toBeCloseTo(initialAnchor[0] + 120);
    expect(card.anchors.outHigh[1]).toBeCloseTo(initialAnchor[1] + 80);

    const sec = layout.section(scene, { title: "Core", x: 240, y: 160, children: [card.block] });
    layout.alignTop(sec, 200);
    expect(card.bounds.left).toBeCloseTo(card.block.bounds.left);
    expect(card.bounds.top).toBeCloseTo(card.block.bounds.top);
    expect(validateDiagram({ cards: [card] }).errors).toEqual([]);

    // Setters remain compatible with callers that assign card.bounds / card.anchors directly,
    // without poisoning the computed anchor cache or leaking mutations from spec.ports.
    const mutablePorts = { outHigh: { side: "right" as const, slot: 0.25 } };
    const card2 = nodeCard(scene, {
      id: "svc2",
      title: "Fresh Cache",
      x: 0,
      y: 0,
      width: 320,
      ports: mutablePorts,
    });
    mutablePorts.outHigh.slot = 0.9;
    translate(card2.block, 100, 0);
    // Assign manual anchors BEFORE reading card2.anchors so computed cache stays at pre-translate bounds.
    card2.anchors = { custom: [999, 888] };
    expect(card2.anchors.custom).toEqual([999, 888]);
    // Reassigning card.bounds to its current Bounds clears manual override and recomputes live 420.
    card2.bounds = card2.bounds;
    expect(card2.anchors.right[0]).toBeCloseTo(420);
    expect(card2.anchors.custom).toBeUndefined();
    expect(card2.anchors.outHigh[1]).toBeCloseTo(card2.bounds.top + card2.bounds.height * 0.25);

    // Exported PlacedModule<TPorts> structural type compiles against live blocks.
    const mod: PlacedModule<{ root: PlacedBlock }> = {
      id: "svc2",
      block: card2.block,
      ports: { root: card2.block },
    };
    expect(mod.ports.root).toBe(card2.block);
  });

  it("aligns a block by its declared .bounds when bounds differ from element envelope", () => {
    const scene = new Scene({ seed: 104, now: SCENE_EPOCH });
    const rect = scene.rect(20, 30, 60, 40);
    // Declared layout bounds include a 10px margin around the inner rectangle.
    const block = new PlacedBlock([rect], new Bounds(10, 20, 80, 60));

    expect(layout.alignLeft(block, 100)).toBe(block);
    expect(block.bounds.left).toBeCloseTo(100);
    expect(Number(rect.x)).toBeCloseTo(110);

    expect(layout.alignTop(block, 200)).toBe(block);
    expect(block.bounds.top).toBeCloseTo(200);
    expect(Number(rect.y)).toBeCloseTo(210);
  });

  it("preserves raw element/array alignment and clears stale non-member bindingTarget", () => {
    const scene = new Scene({ seed: 105, now: SCENE_EPOCH, assetRegistry: AssetRegistry.bundled() });
    const rect = scene.rect(10, 15, 80, 40);
    const wrapped = layout.alignLeft(rect, 50);
    expect(wrapped).toBeInstanceOf(PlacedBlock);
    expect(wrapped.bounds.left).toBeCloseTo(50);
    expect(Number(rect.x)).toBeCloseTo(50);

    const a = scene.rect(0, 0, 40, 20);
    const b = scene.rect(60, 10, 40, 20);
    const wrappedArr = layout.alignBottom([a, b], 100);
    expect(wrappedArr.bounds.bottom).toBeCloseTo(100);
    expect(Number(b.y) + Number(b.height)).toBeCloseTo(100);

    const foreignTarget = scene.rect(300, 300, 20, 20);
    const stale = new PlacedBlock([rect], boundsFor([rect])).withBindingTarget(foreignTarget);
    const alignedStale = layout.centerIn(stale, new Bounds(0, 0, 200, 200));
    expect(alignedStale).toBe(stale);
    expect(alignedStale.bindingTarget).toBeUndefined();
  });

  it("refreshes active row and nested group bounds after calloutRail alignment across finalize, toJson, and renderHtml", () => {
    const makePanelAndRail = (scene: Scene, framed: boolean) => {
      const tree = layout.indentedTree(
        scene,
        {
          name: "Work",
          children: [
            { id: "doc", name: "doc.md", highlighted: true },
            { id: "guide", name: "guide.md", highlighted: true },
          ],
        },
        { framed: false },
      );
      const panel = framed ? layout.windowFrame(scene, tree.block, { title: "Project" }) : tree.block;
      const makeRail = (idPrefix: string, connect = true, extraBody?: string) =>
        scene.calloutRail(
          ["doc", "guide"].map((id, idx) => ({
            id,
            anchor: tree.rows[id].anchorBlock,
            title: id,
            body: idx === 1 && extraBody ? extraBody : "A note",
          })),
          { minGap: 14, idPrefix, connect },
        );
      return { tree, panel, makeRail };
    };

    for (const framed of [true, false]) {
      for (const named of [false, true]) {
        for (const trigger of ["finalize", "toJson", "renderHtml"] as const) {
          const scene = new Scene({ target: "t3-html", seed: 42, now: SCENE_EPOCH });
          const { panel, makeRail } = makePanelAndRail(scene, framed);
          const notes = makeRail("notes");
          const row = named ? layout.row({ panel, notes }, { gap: 72 }) : layout.row([panel, notes], { gap: 72 });
          scene.setRoot(row);

          if (trigger === "finalize") expect(scene.finalize().ok).toBe(true);
          else if (trigger === "toJson") JSON.parse(scene.toJson());
          else expect(scene.renderHtml({ title: "Row Sync", layout: "popover" }).diagnostics).toEqual([]);

          expect(row.bounds.bottom).toBeCloseTo(boundsFor(row.elements).bottom, 4);
          expect(row.bounds.bottom).toBeCloseTo(notes.bounds.bottom, 4);

          layout.alignBottom(row, 700);
          expect(scene.finalize().ok).toBe(true);
          expect(row.bounds.bottom).toBeCloseTo(700, 4);
          expect(boundsFor(row.elements).bottom).toBeCloseTo(700, 4);
          expect(notes.bounds.bottom).toBeCloseTo(700, 4);

          const json1 = scene.toJson();
          const html1 = scene.renderHtml({ title: "Row Sync", layout: "popover" });
          expect(html1.diagnostics).toEqual([]);
          const parsed = JSON.parse(json1) as { elements: Array<{ type: string }> };
          expect(parsed.elements.filter((el) => el.type === "arrow")).toHaveLength(2);
          expect(() => assertNativeBindings(parsed.elements, { requireBoundArrows: true })).not.toThrow();

          // Repeated exports without edits stay idempotent.
          expect(scene.finalize().ok).toBe(true);
          expect(scene.toJson()).toBe(json1);
          expect(scene.renderHtml({ title: "Row Sync", layout: "popover" }).artifact.pages[0].svg).toBe(html1.artifact.pages[0].svg);

          layout.centerIn(row, [0, 0, 1200, 900]);
          expect(scene.finalize().ok).toBe(true);
          const centered = boundsFor(row.elements);
          expect(row.bounds.centerX).toBeCloseTo(600, 4);
          expect(row.bounds.centerY).toBeCloseTo(450, 4);
          expect(centered.centerX).toBeCloseTo(600, 4);
          expect(centered.centerY).toBeCloseTo(450, 4);
        }
      }
    }

    // Nested group with custom declared sibling bounds, two callout rails, and replaced/frozen prior roots.
    const nestedScene = new Scene({ target: "t3-html", seed: 42, now: SCENE_EPOCH });
    const customRect = nestedScene.rect(10, 10, 160, 40);
    const customHeader = new PlacedBlock([customRect], new Bounds(0, 0, 180, 60));
    const { panel, makeRail } = makePanelAndRail(nestedScene, true);
    const primary = makeRail("primary", false);
    const extra = makeRail("extra", false, "Longer second rail body that extends below the primary rail.\nLine two.\nLine three.");

    const frozenPrior = layout.row([panel, primary], { gap: 72 });
    nestedScene.setRoot(frozenPrior);
    Object.freeze(frozenPrior);

    let obsoleteWrites = 0;
    const trackedPrior = layout.row([panel, primary], { gap: 72 });
    let priorBounds = trackedPrior.bounds;
    Object.defineProperty(trackedPrior, "bounds", {
      get: () => priorBounds,
      set: (next: Bounds) => {
        obsoleteWrites += 1;
        priorBounds = next;
      },
    });
    nestedScene.setRoot(trackedPrior);

    const innerRow = layout.row([panel, primary, extra], { gap: 72 });
    const outer = layout.column([customHeader, innerRow], { gap: 24 });
    nestedScene.setRoot(outer);

    const padXBefore = Number(customRect.x) - customHeader.bounds.left;
    const padYBefore = Number(customRect.y) - customHeader.bounds.top;

    expect(nestedScene.finalize().ok).toBe(true);
    expect(obsoleteWrites).toBe(0);
    expect(innerRow.bounds.bottom).toBeCloseTo(boundsFor(innerRow.elements).bottom, 4);
    expect(outer.bounds.bottom).toBeCloseTo(boundsFor(outer.elements).bottom, 4);
    expect(innerRow.bounds.bottom).toBeCloseTo(extra.bounds.bottom, 4);
    expect(customHeader.bounds.width).toBeCloseTo(180, 4);
    expect(customHeader.bounds.height).toBeCloseTo(60, 4);
    expect(Number(customRect.x) - customHeader.bounds.left).toBeCloseTo(padXBefore, 4);
    expect(Number(customRect.y) - customHeader.bounds.top).toBeCloseTo(padYBefore, 4);

    layout.alignBottom(outer, 760);
    expect(nestedScene.finalize().ok).toBe(true);
    expect(obsoleteWrites).toBe(0);
    expect(outer.bounds.bottom).toBeCloseTo(760, 4);
    expect(boundsFor(outer.elements).bottom).toBeCloseTo(760, 4);
    expect(innerRow.bounds.bottom).toBeCloseTo(760, 4);

    // Fixed fitted frames retain their declared frame bounds and genuine child-outside-parent checks.
    const framedModuleScene = new Scene({ seed: 42, now: SCENE_EPOCH });
    const modCtx = makePanelAndRail(framedModuleScene, true);
    const modRow = layout.row([modCtx.panel, modCtx.makeRail("mod-notes")], { gap: 72 });
    const wrappedModule = framedModuleScene.module("Container", modRow);
    const initialFrameHeight = wrappedModule.bounds.height;
    framedModuleScene.setRoot(wrappedModule);
    expect(framedModuleScene.validate().issues.map((issue) => issue.code)).toContain("child-outside-parent");
    expect(wrappedModule.bounds.height).toBeCloseTo(initialFrameHeight, 4);
  });
});
