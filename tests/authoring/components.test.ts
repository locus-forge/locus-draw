import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { Scene, SCENE_EPOCH, assertNativeBindings, defineComponent, layout, nodeCard, translate } from "../../src/index.js";

const card = (scene: Scene, id: string) => nodeCard(scene, { id, title: id, width: 160 }).block;

describe("component composition", () => {
  it("keeps child and frame ports live through placement and routes once on output", () => {
    const s = new Scene({ seed: 42 });
    const lane = defineComponent("Lane", (scene, name: string) => {
      const a = card(scene, name + " A"), b = card(scene, name + " B");
      return scene.module(name, layout.column([a, b], { gap: 24 }), {
        frame: { title: name, padding: 16 }, ports: { a, b },
      });
    });
    const left = lane(s, "Left"), right = lane(s, "Right");
    s.connect(left.port("a"), right.port("a"));
    s.connect(left.port("b"), right.port("a"));
    const root = layout.row([left, right], { gap: 90 });
    s.setRoot(root);
    translate(root, 90, 160);
    expect(left.port("self").bindingTarget).toBe(left.elements[0]);
    expect(s.elements.filter(e => e.type === "arrow")).toHaveLength(0);
    const arrows = s.toSnapshot().elements.filter(e => e.type === "arrow");
    expect(arrows).toHaveLength(2);
    expect(s.finalize().ok).toBe(true);
    expect(s.toObject().elements.filter(e => e.type === "arrow")).toHaveLength(2);
    assertNativeBindings(s.elements, { requireBoundArrows: true });
    const ends = arrows.map(arrow => {
      const points = arrow.points as number[][];
      expect(arrow.endBinding).toMatchObject({ elementId: right.ports.a.bindingTarget!.id });
      expect(Number(arrow.x) + points.at(-1)![0]).toBeCloseTo(right.ports.a.bounds.left);
      return Number(arrow.y) + points.at(-1)![1];
    });
    expect(ends[1] - ends[0]).toBeCloseTo(18);
    expect(s.renderHtml().artifact.pages[0].svg).toContain("Left A");
  });

  it("validates siblings within their own container and checks actual frame padding", () => {
    const s = new Scene();
    const a = card(s, "A"), b = card(s, "B");
    const pair = s.module("Pair", layout.row({ a, b }, { gap: 20 }), { frame: { padding: 16 } });
    s.setRoot(pair);
    expect(s.validate().ok).toBe(true);
    translate(b, -30, 0);
    expect(s.validate().issues.map(i => i.code)).toContain("sibling-overlap");
    expect(() => s.toJson()).toThrow(/overlap/i);
    translate(b, 35, 0);
    expect(s.validate().issues.map(i => i.code)).toContain("child-outside-parent");
    translate(b, -5, 0);
    expect(s.finalize().ok).toBe(true);
  });

  it("avoids unrelated blocks and reports a forced crossing", () => {
    for (const straight of [false, true]) {
      const s = new Scene();
      const [a, b, c] = ["A", "B", "C"].map(id => card(s, id));
      s.setRoot(layout.row([a, b, c], { gap: 64 }));
      s.connect(a, c, straight ? { path: "straight" } : {});
      expect(s.validate().issues.map(i => i.code)).toEqual(straight ? ["arrow-through-block"] : []);
    }
  });

  it("resolves a normalized SVG port on the actual image after nested placement", async () => {
    const s = new Scene();
    const badge = s.svgComponent("arch_build_package_03-05", {
      size: 64, ports: { pin: { side: "right", u: 1, v: 0.25 } },
    });
    const node = card(s, "Deploy");
    s.connect(badge.port("pin"), node);
    s.setRoot(layout.row([layout.windowFrame(s, badge), node], { gap: 60 }));
    const out = join(mkdtempSync(join(tmpdir(), "draw-svg-port-")), "out");
    await s.export(out, { renderer: "resvg" });
    const { elements } = JSON.parse(readFileSync(join(out, "scene.excalidraw"), "utf8"));
    assertNativeBindings(elements, { requireBoundArrows: true });
    expect(elements.find((e: { type: string }) => e.type === "arrow").startBinding)
      .toEqual({ elementId: badge.bindingTarget!.id, fixedPoint: [1, 0.25], mode: "inside" });
    expect(s.renderHtml({ theme: "editorial" }).artifact.pages[0].svg).not.toContain('color="currentColor"');
  });
});

it("delays rail alignment until the outer row has placed both columns", () => {
  const s = new Scene();
  const a = card(s, "Request"), b = card(s, "Reply");
  const notes = s.calloutRail([
    { id: "n1", anchor: a, title: "Start", body: "Save the request." },
    { id: "n2", anchor: b, title: "End", body: "Return the receipt." },
  ]);
  const panel = s.module("Exchange", layout.column([a, b], { gap: 130 }), { frame: { title: "Exchange" } });
  s.setRoot(layout.row([panel, notes], { gap: 100 }));
  expect(s.finalize().ok).toBe(true);
  expect(notes.port("n1").bounds.centerY).toBeCloseTo(a.bounds.centerY);
  expect(notes.port("n2").bounds.centerY).toBeCloseTo(b.bounds.centerY);
  expect(s.elements.filter(e => e.type === "arrow")).toHaveLength(2);
  assertNativeBindings(s.elements, { requireBoundArrows: true });
});

it("rejects foreign ports, reserved names and bad normalized points before adding chrome", () => {
  const s = new Scene();
  const a = card(s, "A"), b = card(s, "B");
  const n = s.elements.length;
  expect(() => s.module("m", a, { ports: { other: b } })).toThrow(/other/);
  expect(() => s.module("m", a, { ports: { self: b } })).toThrow(/self/);
  expect(() => s.svgComponent("arch_build_package_03-05", {
    ports: { pin: { side: "right", u: 0.7, v: 1.2 } },
  })).toThrow(/pin/);
  expect(s.elements).toHaveLength(n);
});

it("does not leave a partial arrow or backlink if a later connection fails", () => {
  const s = new Scene();
  const a = card(s, "A"), b = card(s, "B");
  const orphan = layout.panel(s, 600, 0, 80, 80);
  layout.row([a, b], { gap: 80 });
  s.connect(a, b);
  s.connect(b, orphan);
  expect(() => s.finalize()).toThrow(/binding target/);
  expect(s.elements.some(e => e.type === "arrow")).toBe(false);
  expect(a.bindingTarget!.boundElements ?? []).toEqual([]);
});

it("redraws a moved route without duplicate elements or stale reciprocals", () => {
  const s = new Scene();
  const a = layout.pill(s, "First"), b = layout.pill(s, "Second");
  const row = layout.row([a, b], { gap: 100 });
  s.connect(a, b, { label: "Sends" });
  const frame = s.module("Box", row);
  s.finalize();
  translate(row, 0, 80);
  expect(s.validate().issues[0].code).toBe("child-outside-parent");
  translate(row, 0, -80);
  const top = Number(s.elements.find(e => e.type === "arrow")!.y);
  const outer = s.elements[0];
  translate(frame, 0, 160);
  s.finalize();
  const arrows = s.elements.filter(e => e.type === "arrow");
  expect(arrows).toHaveLength(1);
  expect(arrows[0].y).toBeCloseTo(top + 160);
  expect(arrows[0].groupIds).toEqual(outer.groupIds);
  expect(s.elements.filter(e => e.text === "Sends")).toHaveLength(1);
  assertNativeBindings(s.elements, { requireBoundArrows: true });
});

it("checks the declared clearance and allows a deliberate overlay", () => {
  const s = new Scene();
  const a = card(s, "A"), b = card(s, "B");
  const pair = layout.row([a, b], { gap: 8 });
  s.setRoot(pair, { minGap: 10 });
  expect(s.validate().issues[0].code).toBe("sibling-overlap");
  const stamp = s.module("Mark", layout.badge(s, 1), { overlay: true, frame: { padding: 0 } });
  s.setRoot(layout.group({ pair, stamp }));
  expect(s.validate().ok).toBe(true);
});

it("preserves explicit SVG slots when binding through a module and an immediate route", () => {
  const s = new Scene();
  const icon = s.svgComponent("arch_build_package_03-05", {
    ports: { topPin: { side: "top", u: 0.8, v: 0 } },
  });
  const wrapper = s.module("Package", icon, { ports: { pin: icon.port("topPin") } });
  const other = layout.pill(s, "Source");
  layout.column([other, wrapper], { gap: 80 });
  const { arrow } = layout.connectRouted(s, other, wrapper.port("pin"), { bindings: true });
  expect(arrow.endBinding).toMatchObject({ elementId: icon.bindingTarget!.id, fixedPoint: [0.8, 0] });
  expect(() => wrapper.port("unknown" as "pin")).toThrow(/unknown/);
});

it("places compact primitives like their explicit origin forms", () => {
  const local = new Scene({ seed: 42, now: 0 }), fixed = new Scene({ seed: 42, now: 0 });
  layout.fileGlyph(local);
  layout.folderGlyph(local, { color: "#123456" });
  layout.badge(local, 3);
  layout.pill(local, "Client");
  layout.divider(local, 180);
  layout.insetPanel(local, 200, 90);
  layout.keyValueRow(local, 240, "Model", "A");
  layout.segmentBar(local, 200, 2, 5);
  layout.legend(local, [{ label: "Input", color: "#123456" }]);
  layout.indentedTree(local, { label: "Project", children: [{ title: "Readme" }] });
  layout.calloutRail(local, [{ label: "Readme", body: "Start here." }]);
  layout.fileGlyph(fixed, 0, 0);
  layout.folderGlyph(fixed, 0, 0, { color: "#123456" });
  layout.badge(fixed, 0, 0, 3);
  layout.pill(fixed, 0, 0, "Client");
  layout.divider(fixed, 0, 0, 180);
  layout.insetPanel(fixed, 0, 0, 200, 90);
  layout.keyValueRow(fixed, 0, 0, 240, "Model", "A");
  layout.segmentBar(fixed, 0, 0, 200, 2, 5);
  layout.legend(fixed, 0, 0, [{ label: "Input", color: "#123456" }]);
  layout.indentedTree(fixed, { name: "Project", children: [{ name: "Readme" }] });
  layout.calloutRail(fixed, [{ title: "Readme", body: "Start here." }], { x: 0 });
  expect(local.toObject()).toEqual(fixed.toObject());
});

it("routes around whole unrelated frames and protects a frame's header", () => {
  const s = new Scene();
  const a = layout.pill(s, "Start", { height: 50 });
  const inner = layout.pill(s, "Contents");
  const middle = s.module("Middle", inner, { frame: { title: "Heading", padding: 16 } });
  const b = layout.pill(s, "End", { height: 50 });
  s.setRoot(layout.row([a, middle, b], { gap: 60 }));
  s.connect(a, b, { path: "straight" });
  expect(s.validate().issues.map(i => i.code)).toContain("arrow-through-block");
  translate(inner, 0, middle.bounds.top + 16 - inner.bounds.top);
  expect(s.validate().issues.map(i => i.code)).toContain("child-outside-parent");
});

it("rechecks explicit obstacles on export after they move", () => {
  const s = new Scene();
  const a = layout.pill(s, "Start"), b = layout.pill(s, "End");
  layout.row([a, b], { gap: 350 });
  const obstacle = layout.pill(s, 165, 120, "Moved");
  s.connect(a, b, { path: "straight", obstacles: [a, b, obstacle] });
  expect(s.finalize().ok).toBe(true);
  translate(obstacle, 0, -120);
  expect(() => s.toObject()).toThrow(/arrow-through-block/);
  translate(obstacle, 0, 120);
  expect(s.toObject().elements.filter(e => e.type === "arrow")).toHaveLength(1);
});

it("can move a rail back up and leaves a height-balanced rail alone", () => {
  const s = new Scene();
  const a = layout.pill(s, "Source");
  const rail = s.calloutRail([{ id: "a", title: "A", body: "Note", anchor: a }]);
  const plain = s.calloutRail([{ title: "First", body: "Alpha" }, { title: "Last", body: "Omega" }],
    { connect: false, targetHeight: 550, idPrefix: "plain" });
  s.setRoot(layout.row([a, rail, plain], { gap: 80 }));
  s.finalize();
  const initial = rail.bounds.top;
  expect(plain.bounds.height).toBeCloseTo(550);
  translate(a, 0, 200);
  s.finalize();
  expect(rail.bounds.top).toBeGreaterThan(initial);
  translate(a, 0, -200);
  s.finalize();
  expect(rail.bounds.top).toBeCloseTo(initial);
});

it("rechecks rotated targets and restores previous backlinks on a failed redraw", () => {
  const s = new Scene();
  const a = layout.pill(s, "Start"), b = s.svgComponent("arch_build_package_03-05");
  s.setRoot(layout.row([a, b], { gap: 90 }));
  s.connect(a, b);
  s.finalize();
  b.bindingTarget!.angle = 0.5;
  expect(() => s.toSnapshot()).toThrow(/rotation/);
  b.bindingTarget!.angle = 0;
  Object.freeze(b.bindingTarget);
  translate(a, -50, 0);
  expect(() => s.finalize()).toThrow();
  assertNativeBindings(s.elements, { requireBoundArrows: true });
});

it("reserves the default port on deferred rails", () => {
  const s = new Scene();
  expect(() => s.calloutRail([{ id: "self", title: "Name", body: "Details" }])).toThrow(/self/);
  expect(s.elements).toHaveLength(0);
});

it("syncs shared endpoint groupIds in place without redrawing or altering route IDs, direction, or bindings", () => {
  const s = new Scene({ seed: 73, now: SCENE_EPOCH });
  const a = layout.pill(s, "First"), b = layout.pill(s, "Second");
  const row = layout.row([a, b], { gap: 120 });
  s.setRoot(row);
  s.connect(a, b, { label: "Sends" });
  s.connect(b, a, { label: "Replies" });

  const capture = () => {
    const json = s.toJson();
    const elements = JSON.parse(json).elements as Array<Record<string, any>>;
    assertNativeBindings(elements, { requireBoundArrows: true });
    const forward = elements.find(e => e.type === "arrow" && e.startBinding.elementId === a.bindingTarget!.id)!;
    const reverse = elements.find(e => e.type === "arrow" && e.startBinding.elementId === b.bindingTarget!.id)!;
    const sendLabel = elements.find(e => e.text === "Sends")!;
    const replyLabel = elements.find(e => e.text === "Replies")!;
    return { json, forward, reverse, sendLabel, replyLabel };
  };

  const before = capture();
  expect(before.forward.groupIds).toEqual([]);
  expect(before.sendLabel.groupIds).toEqual([]);
  expect(before.reverse.endBinding.elementId).toBe(a.bindingTarget!.id);
  expect(before.reverse.points.at(-1)![0]).toBeLessThan(before.reverse.points[0][0]);

  // Grouping only one endpoint adds no shared group and keeps route IDs intact.
  s.group(a.elements);
  const singleEnd = capture();
  expect(singleEnd.forward.id).toBe(before.forward.id);
  expect(singleEnd.sendLabel.id).toBe(before.sendLabel.id);
  expect(singleEnd.forward.groupIds).toEqual([]);
  expect(singleEnd.sendLabel.groupIds).toEqual([]);

  // Grouping both endpoints without moving them updates membership in place without redrawing.
  s.group(row.elements);
  const g1 = (a.bindingTarget!.groupIds as string[]).at(-1)!;
  const grouped = capture();
  for (const key of ["forward", "reverse", "sendLabel", "replyLabel"] as const) {
    expect(grouped[key].id).toBe(before[key].id);
    expect(grouped[key].groupIds).toEqual([g1]);
  }
  expect(grouped.forward.points).toEqual(before.forward.points);
  expect(grouped.reverse.points).toEqual(before.reverse.points);

  // Nested outer group and whole-scene group keep inner-to-outer order without duplicates.
  s.group(row.elements);
  const g2 = (a.bindingTarget!.groupIds as string[]).at(-1)!;
  expect(capture().forward.groupIds).toEqual([g1, g2]);

  s.group(s.elements);
  const g3 = (a.bindingTarget!.groupIds as string[]).at(-1)!;
  const allGrouped = capture();
  for (const key of ["forward", "reverse", "sendLabel", "replyLabel"] as const) {
    expect(allGrouped[key].id).toBe(before[key].id);
    expect(allGrouped[key].groupIds).toEqual([g1, g2, g3]);
  }

  expect(capture().json).toBe(allGrouped.json);
  const html = s.renderHtml({ title: "Group Sync" });
  expect(html.diagnostics).toEqual([]);
  expect(s.renderHtml({ title: "Group Sync" }).artifact.pages[0].svg).toBe(html.artifact.pages[0].svg);
});

it("preserves manual groups and nesting order across membership edits, redraws, and failed exports", () => {
  const s = new Scene({ seed: 73, now: SCENE_EPOCH });
  const a = layout.pill(s, "First"), mid = layout.pill(s, "Mid"), b = layout.pill(s, "Second");
  const row = layout.row([a, mid, b], { gap: 60 });
  translate(mid, 0, 120);
  s.setRoot(row);
  s.connect(a, b, { label: "Sends", path: "straight" });
  s.group([...a.elements, ...b.elements]);
  const g1 = (a.bindingTarget!.groupIds as string[]).at(-1)!;

  s.toJson();
  const arrow = s.elements.find(e => e.type === "arrow")!;
  const label = s.elements.find(e => e.text === "Sends")!;
  (arrow.groupIds as string[]).push("manual-arrow");
  (label.groupIds as string[]).push("manual-label");

  // Outer group, inner group insertion, and shared group removal preserve manual groups in order.
  s.group([...a.elements, ...b.elements]);
  const g2 = (a.bindingTarget!.groupIds as string[]).at(-1)!;
  s.toJson();
  expect(arrow.groupIds).toEqual([g1, "manual-arrow", g2]);
  expect(label.groupIds).toEqual([g1, "manual-label", g2]);

  (a.bindingTarget!.groupIds as string[]).unshift("g0");
  (b.bindingTarget!.groupIds as string[]).unshift("g0");
  s.toJson();
  expect(arrow.groupIds).toEqual(["g0", g1, "manual-arrow", g2]);

  b.bindingTarget!.groupIds = (b.bindingTarget!.groupIds as string[]).filter(id => id !== g1);
  s.toJson();
  expect(arrow.groupIds).toEqual(["g0", "manual-arrow", g2]);
  expect(label.groupIds).toEqual(["g0", "manual-label", g2]);

  // Failed exports (sibling-overlap and arrow-through-block) must not mutate route groupIds.
  s.group([...a.elements, ...b.elements]);
  const g3 = (a.bindingTarget!.groupIds as string[]).at(-1)!;
  translate(b, -200, 0);
  expect(() => s.toJson()).toThrow(/sibling-overlap/);
  expect(arrow.groupIds).toEqual(["g0", "manual-arrow", g2]);

  translate(b, 200, 0);
  translate(mid, 0, -120);
  expect(() => s.toJson()).toThrow(/arrow-through-block/);
  expect(s.elements.find(e => e.type === "arrow")!.id).toBe(arrow.id);
  expect(arrow.groupIds).toEqual(["g0", "manual-arrow", g2]);

  // Recovery without net move syncs g3 in place; subsequent move redraws while keeping manual groups.
  translate(mid, 0, 120);
  s.toJson();
  expect(s.elements.find(e => e.type === "arrow")!.id).toBe(arrow.id);
  expect(arrow.groupIds).toEqual(["g0", "manual-arrow", g2, g3]);
  expect(label.groupIds).toEqual(["g0", "manual-label", g2, g3]);

  translate(row, 0, 16);
  s.toJson();
  expect(s.elements.find(e => e.type === "arrow")!.groupIds).toEqual(["g0", "manual-arrow", g2, g3]);
  expect(s.elements.find(e => e.text === "Sends")!.groupIds).toEqual(["g0", "manual-label", g2, g3]);
  assertNativeBindings(s.elements, { requireBoundArrows: true });

  // Atomic rollback if an in-place route groupIds write fails on a label or a later arrow.
  const makeAtomicPair = () => {
    const atomic = new Scene({ seed: 73, now: SCENE_EPOCH });
    const x1 = layout.pill(atomic, "X1"), x2 = layout.pill(atomic, "X2");
    const atomicRow = layout.row([x1, x2], { gap: 100 });
    atomic.setRoot(atomicRow);
    atomic.connect(x1, x2, { label: "One" });
    atomic.connect(x2, x1, { label: "Two" });
    atomic.toJson();
    return { atomic, atomicRow, x1, x2 };
  };

  const labelFreeze = makeAtomicPair();
  const [lfArrow1, lfArrow2] = labelFreeze.atomic.elements.filter(e => e.type === "arrow");
  const lfLabel1 = labelFreeze.atomic.elements.find(e => e.text === "One")!;
  Object.freeze(lfLabel1);
  labelFreeze.atomic.group(labelFreeze.atomicRow.elements);
  expect(() => labelFreeze.atomic.toJson()).toThrow();
  expect(lfArrow1.groupIds).toEqual([]);
  expect(lfArrow2.groupIds).toEqual([]);

  const arrowFreeze = makeAtomicPair();
  const [afArrow1, afArrow2] = arrowFreeze.atomic.elements.filter(e => e.type === "arrow");
  const afLabel1 = arrowFreeze.atomic.elements.find(e => e.text === "One")!;
  Object.freeze(afArrow2);
  arrowFreeze.atomic.group(arrowFreeze.atomicRow.elements);
  expect(() => arrowFreeze.atomic.toJson()).toThrow();
  expect(afArrow1.groupIds).toEqual([]);
  expect(afLabel1.groupIds).toEqual([]);

  // Out-of-order retained common groups fall back cleanly to endpoint order followed by manual groups.
  a.bindingTarget!.groupIds = [g3, "g0"];
  b.bindingTarget!.groupIds = [g3, "g0"];
  s.toJson();
  expect(s.elements.find(e => e.type === "arrow")!.groupIds).toEqual([g3, "g0", "manual-arrow"]);
  expect(s.elements.find(e => e.text === "Sends")!.groupIds).toEqual([g3, "g0", "manual-label"]);
});
