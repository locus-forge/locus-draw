import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { assertNativeBindings, layout, Scene } from "../../src/index.js";
import { writeTreeSpecDiagram } from "../../src/authoring/tree-spec.js";
import { TREE_PORT_OFFSET, treePort, verticalTreePort } from "../../src/geometry/treePort.js";

const root: layout.TreeNodeSpec = {
  id: "topic", title: "Statistical tests", children: [
    { id: "scope", title: "Scope", children: [{ id: "tools", title: "Tool taxonomy" }, { id: "terms", title: "Terms" }] },
    { id: "numeric", title: "Numeric tests" },
    { id: "drift", title: "Drift monitoring", children: [{ id: "batch", title: "Batch drift" }] },
  ],
};

const absolute = (arrow: Record<string, unknown>) =>
  (arrow.points as number[][]).map(([x, y]) => [Number(arrow.x) + x, Number(arrow.y) + y]);

describe("mind map", () => {
  it("starts every child edge at its parent's single port and binds both ends", () => {
    const scene = new Scene();
    const tree = layout.mindMap(scene, { root });
    assertNativeBindings(scene.elements);
    expect(tree.primaryEdges.map(e => `${e.from}>${e.to}`)).toEqual([
      "topic>scope", "scope>tools", "scope>terms", "topic>numeric", "topic>drift", "drift>batch",
    ]);
    for (const { from, to, arrow } of tree.primaryEdges) {
      const parent = tree.nodes[from].bounds, child = tree.nodes[to].bounds;
      const port = treePort({ x: parent.left, y: parent.top, width: parent.width, height: parent.height });
      const points = absolute(arrow);
      expect(points[0]).toEqual([parent.right, port.y]);
      expect(points[1]).toEqual([parent.right + TREE_PORT_OFFSET, port.y]);
      expect(points.at(-1)![0]).toBeCloseTo(child.left, 6);
      expect(points.at(-1)![1]).toBeCloseTo(child.top + child.height / 2, 6);
      expect(arrow).toMatchObject({ startArrowhead: null, endArrowhead: null, roundness: null });
      expect(arrow.startBinding).toMatchObject({ fixedPoint: [1, 0.5001] });
      expect(arrow.endBinding).toMatchObject({ fixedPoint: [0, 0.5001] });
    }
    // Leaves have no port: nothing starts at a leaf's right edge.
    expect(tree.primaryEdges.some(e => ["tools", "terms", "numeric", "batch"].includes(e.from))).toBe(false);
  });

  it("keeps pills at text width and lays children in columns to the right", () => {
    const tree = layout.mindMap(new Scene(), { root });
    const { topic, scope, numeric, drift, tools, batch } = tree.nodes;
    expect(scope.bounds.left).toBe(numeric.bounds.left);
    expect(scope.bounds.width).not.toBe(drift.bounds.width);
    expect(scope.bounds.left - topic.bounds.right).toBe(64);
    expect(tools.bounds.left).toBe(batch.bounds.left);
    expect(scope.bounds.bottom).toBeLessThan(numeric.bounds.top);
    expect(numeric.bounds.bottom).toBeLessThan(drift.bounds.top);
  });

  it("exports collapsible branches from semantic node IDs", () => {
    const scene = new Scene();
    layout.mindMap(scene, { root });
    const { artifact, diagnostics } = scene.renderHtml();
    expect(diagnostics).toEqual([]);
    const { branches } = artifact.pages[0];
    expect(branches["node:topic"].slice().sort()).toEqual(
      ["node:batch", "node:drift", "node:numeric", "node:scope", "node:terms", "node:tools"]);
    expect(branches["node:scope"].slice().sort()).toEqual(["node:terms", "node:tools"]);
    expect(branches["node:numeric"]).toBeUndefined();
  });

  it("refuses notes, bullets and a level gap without room for the port", () => {
    const scene = new Scene();
    expect(() => layout.mindMap(scene, { root: { ...root, note: "Later" } })).toThrow(/title, icon or status/);
    expect(() => layout.mindMap(scene, { root: { id: "a", title: "A", children: [{ id: "b", title: "B", bullets: ["x"] }] } }))
      .toThrow(/title, icon or status/);
    expect(() => layout.mindMap(scene, { root }, { levelGap: 20 })).toThrow(/level gap/);
    expect(() => layout.mindMap(scene, { root: { ...root, children: [{ id: "topic", title: "Again" }] } })).toThrow(/Duplicate/);
  });

  it("draws the same map from a tree spec", () => {
    const dir = mkdtempSync(join(tmpdir(), "locus-draw-mind-map-"));
    try {
      const out = join(dir, "mind-map.excalidraw");
      const result = writeTreeSpecDiagram({ title: "Statistics", layout: "mind-map", root }, out);
      expect(result.layout).toBe("mind-map");
      const elements = JSON.parse(readFileSync(out, "utf8")).elements as Array<Record<string, unknown>>;
      expect(elements.filter(e => e.type === "arrow")).toHaveLength(6);
      expect(layout.planTreeLayout({ root }).family).toBe("tree");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("supports top-down vertical direction ('vertical' and 'TB') with bottom ports and native bindings", () => {
    for (const direction of ["vertical", "TB"] as const) {
      const scene = new Scene();
      const tree = layout.mindMap(scene, { root }, { direction });
      assertNativeBindings(scene.elements);
      expect(tree.primaryEdges.map(e => `${e.from}>${e.to}`)).toEqual([
        "topic>scope", "scope>tools", "scope>terms", "topic>numeric", "topic>drift", "drift>batch",
      ]);

      for (const { from, to, arrow } of tree.primaryEdges) {
        const parent = tree.nodes[from].bounds, child = tree.nodes[to].bounds;
        const port = verticalTreePort({ x: parent.left, y: parent.top, width: parent.width, height: parent.height });
        const points = absolute(arrow);
        expect(points[0]).toEqual([port.x, parent.bottom]);
        expect(points[1]).toEqual([port.x, parent.bottom + TREE_PORT_OFFSET]);
        expect(points.at(-1)![0]).toBeCloseTo(child.left + child.width / 2, 6);
        expect(points.at(-1)![1]).toBeCloseTo(child.top, 6);
        expect(arrow).toMatchObject({ startArrowhead: null, endArrowhead: null, roundness: null });
        expect(arrow.startBinding).toMatchObject({ fixedPoint: [0.5001, 1] });
        expect(arrow.endBinding).toMatchObject({ fixedPoint: [0.5001, 0] });
      }

      const { topic, scope, numeric, drift, tools, terms, batch } = tree.nodes;
      // Depth rows stack top-to-bottom with default levelGap = 64
      expect(scope.bounds.top).toBe(numeric.bounds.top);
      expect(numeric.bounds.top).toBe(drift.bounds.top);
      expect(scope.bounds.top - topic.bounds.bottom).toBe(64);
      expect(tools.bounds.top).toBe(terms.bounds.top);
      expect(terms.bounds.top).toBe(batch.bounds.top);
      expect(tools.bounds.top - scope.bounds.bottom).toBe(64);

      // Sibling subtrees pack left-to-right without horizontal overlap
      expect(tools.bounds.right).toBeLessThan(terms.bounds.left);
      expect(terms.bounds.right).toBeLessThan(numeric.bounds.left);
      expect(numeric.bounds.right).toBeLessThan(drift.bounds.left);
      expect(numeric.bounds.right).toBeLessThan(batch.bounds.left);

      // Parents center horizontally over their children's band
      const scopeBandMid = (tools.bounds.left + terms.bounds.right) / 2;
      expect(scope.bounds.centerX).toBeCloseTo(scopeBandMid, 6);
      const topicBandMid = (Math.min(tools.bounds.left, scope.bounds.left) + Math.max(drift.bounds.right, batch.bounds.right)) / 2;
      expect(topic.bounds.centerX).toBeCloseTo(topicBandMid, 6);

      // Leaves have no outgoing port
      expect(tree.primaryEdges.some(e => ["tools", "terms", "numeric", "batch"].includes(e.from))).toBe(false);
    }

    // "LR" matches default horizontal layout; invalid direction or narrow levelGap throws
    const lr = layout.mindMap(new Scene(), { root }, { direction: "LR" });
    expect(lr.nodes.scope.bounds.left - lr.nodes.topic.bounds.right).toBe(64);
    expect(() => layout.mindMap(new Scene(), { root }, { direction: "vertical", levelGap: 20 })).toThrow(/level gap/);
    expect(() => layout.mindMap(new Scene(), { root }, { direction: "diagonal" as layout.TreeDirection })).toThrow(/direction/i);
  });

  it("draws a vertical mind map from a tree spec with options.direction", () => {
    const dir = mkdtempSync(join(tmpdir(), "locus-draw-vertical-mind-map-"));
    try {
      const out = join(dir, "vertical-mind-map.excalidraw");
      const result = writeTreeSpecDiagram({
        title: "Statistics",
        layout: "mind-map",
        options: { direction: "vertical" },
        root,
      }, out);
      expect(result.layout).toBe("mind-map");
      const elements = JSON.parse(readFileSync(out, "utf8")).elements as Array<Record<string, unknown>>;
      const arrows = elements.filter(e => e.type === "arrow");
      expect(arrows).toHaveLength(6);
      for (const arrow of arrows) {
        expect(arrow.startBinding).toMatchObject({ fixedPoint: [0.5001, 1] });
        expect(arrow.endBinding).toMatchObject({ fixedPoint: [0.5001, 0] });
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
