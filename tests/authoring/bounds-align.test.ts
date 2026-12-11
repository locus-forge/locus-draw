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
  translate,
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
});
