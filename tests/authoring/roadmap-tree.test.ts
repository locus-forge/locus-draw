import { describe, expect, it } from "vitest";
import { assertNativeBindings, layout, Scene } from "../../src/index.js";

const spec: layout.TreeLayoutSpec = {
  root: {
    id: "topic", title: "On call", children: [
      { id: "a", title: "Diagnosis", children: [
        { id: "logs", title: "Logs" },
        { id: "traces", title: "Distributed traces", children: [{ id: "spans", title: "Span duration" }] },
      ] },
      { id: "b", title: "Response", children: [{ id: "update", title: "Send updates" }] },
    ],
  },
};

describe("roadmap tree", () => {
  it.each(["default", "handwritten"] as const)("keeps %s labels and their curves editable", (style) => {
    const scene = new Scene({ style });
    const tree = layout.roadmapTree(scene, spec, { x: 45, y: 70, levelGap: 40 });
    expect(tree.bounds.left).toBeCloseTo(45);
    expect(tree.bounds.top).toBeCloseTo(70);
    const { topic, a, b, traces, logs, spans, update } = tree.nodes;
    expect(topic.bounds.left - a.bounds.right).toBeCloseTo(40);
    expect(b.bounds.left - topic.bounds.right).toBeCloseTo(40);
    expect(traces.bounds.left - spans.bounds.right).toBeCloseTo(40);
    expect(update.bounds.left - b.bounds.right).toBeCloseTo(40);
    expect(logs.bounds.bottom).toBeLessThan(traces.bounds.top);
    expect(logs.bounds.right).toBeCloseTo(traces.bounds.right);
    expect(logs.bindingTarget?.strokeColor).toBe("transparent");
    expect(scene.elements.filter(e => e.type === "rectangle" && e.strokeColor !== "transparent")).toHaveLength(3);
    expect(tree.primaryEdges).toHaveLength(6);
    for (const { from, to, arrow } of tree.primaryEdges) {
      expect(arrow).toMatchObject({
        startBinding: { elementId: tree.nodes[from].bindingTarget?.id },
        endBinding: { elementId: tree.nodes[to].bindingTarget?.id },
        startArrowhead: null, endArrowhead: null,
      });
    }
    assertNativeBindings(scene.elements);
  });

  it("binds both branches when spacing and origins are fractional", () => {
    const root = { id: "a", title: "Root", children: [{ id: "b", title: "Left" }, { id: "c", title: "Right" }] };
    for (const options of [{ x: 0.3 }, { levelGap: 44.3 }, { x: 80, levelGap: 49.1 }]) {
      const scene = new Scene();
      const { primaryEdges } = layout.roadmapTree(scene, { root }, options);
      expect(primaryEdges[0].arrow.endBinding).toMatchObject({ fixedPoint: [1, 0.5001] });
      expect(primaryEdges[1].arrow.startBinding).toMatchObject({ fixedPoint: [1, 0.5001] });
      assertNativeBindings(scene.elements);
    }
  });

  it("balances by subtree height and keeps each side in input order", () => {
    const root = { ...spec.root, children: [
      ...spec.root.children!, { id: "c", title: "Practice" }, { id: "d", title: "Notes" },
    ] };
    const tree = layout.roadmapTree(new Scene(), { root });
    const { a, b, c, d, topic } = tree.nodes;
    expect(a.bounds.right).toBeLessThan(topic.bounds.left);
    expect(b.bounds.left).toBeGreaterThan(topic.bounds.right);
    expect(c.bounds.left).toBe(b.bounds.left);
    expect(b.bounds.bottom).toBeLessThan(c.bounds.top);
    expect(d.bounds.right).toBe(a.bounds.right);
    expect(tree.nodes.spans.bounds.bottom).toBeLessThan(d.bounds.top);
  });

  it("leaves a single topic centered and branches only where the data splits", () => {
    const root = { id: "one", title: "Only topic" };
    const diagram = layout.roadmapTree(new Scene(), { root });
    expect(diagram.primaryEdges).toHaveLength(0);
    expect(diagram.bounds).toEqual(diagram.nodes.one.bounds);
    const chain = layout.roadmapTree(new Scene(), { root: { ...root, children: [spec.root] } });
    expect(chain.nodes.topic.bounds.right).toBeLessThan(chain.nodes.one.bounds.left);
    expect(chain.nodes.b.bounds.right).toBeLessThan(chain.nodes.topic.bounds.left);
  });

  it("preserves secondary edges, sidecars and the default family", () => {
    expect(layout.planTreeLayout(spec).family).toBe("tree");
    const tree = layout.roadmapTree(new Scene(), {
      ...spec,
      secondaryEdges: [{ from: "logs", to: "update" }],
      sidecars: [{ id: "note", attachTo: "update", title: "Contacts", side: "right" }],
    });
    expect(tree.secondaryEdges).toHaveLength(1);
    expect(tree.sidecars.note.bounds.left).toBeGreaterThan(tree.nodes.update.bounds.right);
  });

  it("reports duplicate IDs and unsupported label data before drawing", () => {
    const scene = new Scene();
    const root = { id: "a", title: "Root" };
    expect(() => layout.roadmapTree(scene, { root: { ...root, children: [root] } })).toThrow(/duplicate/i);
    expect(() => layout.roadmapTree(scene, { root: { ...root, note: "Later" } })).toThrow(/titles only/);
    expect(() => layout.roadmapTree(scene, { root: { ...root, title: "A\nB" } })).toThrow(/single-line/);
    expect(scene.elements).toHaveLength(0);
  });
});
