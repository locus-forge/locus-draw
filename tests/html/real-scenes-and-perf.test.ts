import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { Scene, buildDiagramSpec, diagram, layout } from "../../src/index.js";
import { bindingsFromC4, bindingsFromFlow, bindingsFromTree, toHtmlDocument } from "../../src/html/index.js";
import type { RenderHtmlOptions } from "../../src/html/index.js";

function flowFixture() {
  const scene = new Scene({ target: "t3-html" });
  const result = diagram.flow(scene, {
    title: "Document publishing",
    nodes: {
      draft: { title: "Draft", bullets: ["Load manuscript"] },
      review: { title: "Review", role: "risk", bullets: ["Check citations"] },
      publish: { title: "Publish", role: "added" },
    },
    edges: [
      { id: "submit", from: "draft", to: "review" },
      { id: "approve", from: "review", to: "publish", label: "Approved", role: "added" },
    ],
  }).layout();
  const options: RenderHtmlOptions = {
    bindings: bindingsFromFlow(result),
    details: [{ target: { kind: "node", id: "review" }, summary: "Check citations",
      details: "Read the **editorial guide**.", detailsFormat: "commonmark-v1", sources: ["docs/editorial.md"] }],
  };
  return { scene, result, options };
}

function c4Fixture() {
  const result = buildDiagramSpec({
    template: "c4.container", title: "Library Loans deployment", palette: "c4-blue",
    system: { id: "library", name: "Library Loans", description: "Handles loans.",
      containers: [
        { id: "web", name: "Reader Web", technology: "React", description: "Accepts requests." },
        { id: "api", name: "Loan API", technology: "Node.js", description: "Processes loans." },
        { id: "store", name: "Loan Store", technology: "PostgreSQL", description: "Stores loans." },
      ],
    },
    relationships: [
      { id: "request", from: "web", to: "api", description: "Requests loan", technology: "HTTPS" },
      { id: "save", from: "api", to: "store", description: "Records loan", technology: "SQL" },
    ],
  });
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
  const options = { bindings: bindingsFromC4(result.metadata) };
  return { scene: result.scene, result, options };
}

describe("authoring examples", () => {
  it("writes a complete HTML document for a grouped and routed linear process", () => {
    const scene = new Scene({ target: "t3-html" });
    const blocks = ["Arrive", "Register", "Hand badge"].map((text, index) => {
      const x = index * 140;
      const frame = scene[index === 0 ? "ellipse" : "rect"](x, 0, 100, 50);
      const label = scene.text(x + 5, 15, text, { width: 90, size: 15, align: "center" });
      return scene.group([frame, label]).withBindingTarget(frame);
    });
    blocks.slice(1).forEach((block, i) => layout.connectRouted(scene, blocks[i], block, {
      from: "right", to: "left", path: "straight", bindings: true,
    }));
    const dir = mkdtempSync(join(import.meta.dirname, ".html-output-"));
    try {
      const path = join(dir, "nested", "process.html");
      const { artifact, diagnostics } = scene.writeHtml(path, { target: "t3" });
      expect(diagnostics).toEqual([]);
      const html = readFileSync(path, "utf8");
      expect(html).toBe(toHtmlDocument(artifact, { target: "t3" }));
      expect(html).toMatch(/^<!doctype html>/i);
      for (const label of ["Arrive", "Register", "Hand badge"]) expect(html).toContain(`>${label}</tspan>`);
      expect(artifact.pages[0].svg.match(/<path\b/g)).toHaveLength(4);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("maps flow objects, role colors, source citations, and symmetric adjacency", () => {
    const { scene, result, options } = flowFixture();
    expect(options.bindings).toContainEqual(expect.objectContaining({
      target: { kind: "edge", id: "approve" }, title: "Approved",
      elementIds: [result.edgeArrows[1].id, result.edgeLabels[0].id],
      endpoints: { from: "review", to: "publish" },
    }));
    const { artifact, diagnostics } = scene.renderHtml(options);
    expect(diagnostics).toEqual([]);
    const { objects, adjacency, roles } = artifact.pages[0];
    expect(objects["node:review"]).toMatchObject({
      title: "Review", role: "risk", sources: ["docs/editorial.md"],
      detailsHtml: "<p>Read the <strong>editorial guide</strong>.</p>",
    });
    expect(roles).toEqual(expect.arrayContaining(["risk", "added"]));
    expect(adjacency["node:review"].sort()).toEqual(["edge:approve", "edge:submit", "node:draft", "node:publish"]);
    expect(adjacency["edge:approve"].sort()).toEqual(["node:publish", "node:review"]);
  });

  it("keeps the full semantic title when the flow helper reads a visually wrapped heading", () => {
    const scene = new Scene();
    const title = "A full semantic heading for the narrow card";
    const flow = diagram.flow(scene, { nodes: { narrow: { title, width: 145 } } }).layout();
    expect(bindingsFromFlow(flow)[0].title).toBe(title);
  });

  it("maps C4 metadata to the drawn boundary, containers and routed relationships", () => {
    const { scene, result, options } = c4Fixture();
    expect(bindingsFromC4(result)).toEqual(options.bindings);
    expect(options.bindings).toHaveLength(6);
    const edge = result.metadata.relationships[1];
    expect(options.bindings).toContainEqual(expect.objectContaining({
      target: { kind: "edge", id: "save" }, title: "Records loan", elementIds: edge.elementIds,
      endpoints: { from: "api", to: "store" },
    }));
    const { artifact, diagnostics } = scene.renderHtml(options);
    expect(diagnostics).toEqual([]);
    expect(artifact.pages[0].objects["area:library"].title).toBe("Library Loans");
    expect(artifact.pages[0].adjacency["edge:save"]).toEqual(expect.arrayContaining(["node:api", "node:store"]));
  });

  it("makes C4 relationships and the system boundary available to direct renderHtml callers", () => {
    const { scene } = c4Fixture();
    const { objects } = scene.renderHtml().artifact.pages[0];
    expect(Object.keys(objects)).toEqual(expect.arrayContaining(["area:library", "edge:request", "edge:save"]));
  });

  it("keeps direct and transitive tree descendants distinct from a sibling and its callout", () => {
    const scene = new Scene();
    const tree = layout.indentedTree(scene, {
      id: "root", name: "repo/", kind: "folder", children: [
        { id: "src", name: "src/", kind: "folder", children: [{ id: "index", name: "index.ts", kind: "file" }] },
        { id: "readme", name: "README.md", kind: "file", highlighted: true },
      ],
    });
    const rail = layout.calloutRail(scene, [{ id: "intro", title: "Overview", body: "Start here.",
      number: 1, anchor: tree.rows.readme.anchorBlock }], { x: tree.block.bounds.right + 75 });
    expect(rail.connectors).toHaveLength(1);
    const bindings = bindingsFromTree(tree);
    expect(bindings.map(b => [b.target.id, b.parentId])).toEqual([
      ["root", undefined], ["src", "root"], ["index", "src"], ["readme", "root"],
    ]);
    for (const options of [{}, { bindings }]) {
      const { artifact, diagnostics } = scene.renderHtml(options);
      expect(diagnostics).toEqual([]);
      const { branches, objects, svg } = artifact.pages[0];
      expect(branches["node:root"].slice().sort()).toEqual(["node:index", "node:readme", "node:src"]);
      expect(branches["node:src"]).toEqual(["node:index"]);
      expect(objects["area:intro"].title).toBe("Overview");
      expect(svg).toContain('data-locus-parent="node:src"');
    }
  });

  it("includes branch guides when the tree helper supplies all bindings explicitly", () => {
    const scene = new Scene();
    const tree = layout.indentedTree(scene, {
      id: "root", name: "repo/", children: [{ id: "src", name: "src/" }, { id: "doc", name: "guide.md" }],
    });
    const automatic = scene.getBindings();
    const explicit = bindingsFromTree(tree);
    for (const binding of automatic) {
      const match = explicit.find(candidate => candidate.target.id === binding.target.id);
      expect(match?.elementIds.slice().sort()).toEqual(binding.elementIds.slice().sort());
    }
  });

  it("keeps explicit bindingsFromTree parents unambiguous when idPrefix begins with a target-kind prefix", () => {
    const scene = new Scene();
    const prefixed = layout.indentedTree(scene, {
      id: "root", name: "repo-a/", children: [{ id: "cfg", name: "a.json" }],
    }, { x: 20, y: 20, idPrefix: "node:repo" });
    const plain = layout.indentedTree(scene, {
      id: "root", name: "repo-b/", children: [{ id: "cfg", name: "b.json" }],
    }, { x: 320, y: 20, idPrefix: "repo" });

    const explicit = [...bindingsFromTree(prefixed), ...bindingsFromTree(plain)];
    for (const options of [{}, { bindings: explicit }, { autoBindings: false, bindings: explicit }]) {
      const { artifact, diagnostics } = scene.renderHtml(options);
      expect(diagnostics).toEqual([]);
      const { branches } = artifact.pages[0];
      expect(branches["node:node:repo:root"]).toEqual(["node:node:repo:cfg"]);
      expect(branches["node:repo:root"]).toEqual(["node:repo:cfg"]);
    }
  });

  it("renders sequence lifelines, calls and returns with their authored labels", () => {
    const result = buildDiagramSpec({
      template: "sequence.interaction", title: "Reservation exchange",
      participants: [{ id: "client", name: "Client" }, { id: "api", name: "API" }],
      messages: [
        { id: "reserve", from: "client", to: "api", label: "Reserve seat", kind: "call" },
        { id: "reply", from: "api", to: "client", label: "Confirmed", kind: "return" },
      ],
    });
    if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
    const { artifact, diagnostics } = result.scene.renderHtml();
    expect(diagnostics).toEqual([]);
    const { svg } = artifact.pages[0];
    for (const label of ["Client", "API", "Reserve seat", "Confirmed"]) expect(svg).toContain(label);
    expect(svg).toContain("stroke-dasharray");
  });
});

describe("warm in-process render and T3 packaging", () => {
  it.each([["flow", flowFixture], ["C4", c4Fixture]] as const)("%s p95 stays below 50 ms", (name, fixture) => {
    const { scene, options } = fixture();
    const render = () => toHtmlDocument(scene.renderHtml(options).artifact, { target: "t3" });
    for (let i = 0; i < 10; i++) render();
    const samples = Array.from({ length: 50 }, () => {
      const start = performance.now();
      render();
      return performance.now() - start;
    }).sort((a, b) => a - b);
    const median = (samples[24] + samples[25]) / 2;
    const p95 = samples[47];
    console.info(`${name}, 50 warm renders: median ${median.toFixed(3)} ms, p95 ${p95.toFixed(3)} ms`);
    expect(p95).toBeLessThan(50);
  });
});
