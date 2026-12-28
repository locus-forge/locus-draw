import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { assetsMain, exportBundledAssets } from "../../src/assets/registry.js";
import { authoringMain as main } from "../../src/cli/authoring.js";

describe("assets CLI", () => {
  it("lists, shows, and exports bundled assets", () => {
    expect(assetsMain(["groups"])).toBe(0);
    expect(assetsMain(["show", "robot_agent"])).toBe(0);
    expect(assetsMain(["--pack", "trading", "groups"])).toBe(0);

    const root = mkdtempSync(join(tmpdir(), "locus-draw-export-"));
    const target = exportBundledAssets(join(root, "asset-catalog"));
    expect(existsSync(join(target, "manifest.json"))).toBe(true);
    expect(existsSync(join(target, "svg"))).toBe(true);
  });
});

describe("locus-draw spec and example commands", () => {
  it("runs bundled example command", () => {
    const root = mkdtempSync(join(tmpdir(), "locus-draw-example-"));
    expect(main(["example", "locus-draw-architecture", "--out-dir", join(root, "out")])).toBe(0);

    const data = JSON.parse(readFileSync(join(root, "out", "locus-draw-architecture.excalidraw"), "utf8"));
    expect(data.type).toBe("excalidraw");
    expect(data.elements.length).toBeGreaterThan(0);
    expect(data.elements).toContainEqual(expect.objectContaining({ text: "JavaScript\n.mjs" }));
    expect(Object.keys(data.files).length).toBeGreaterThan(0);

    const semanticOut = join(root, "semantic");
    expect(main(["example", "architecture-semantic-redraw", "--out-dir", semanticOut])).toBe(0);

    const semantic = JSON.parse(readFileSync(join(semanticOut, "architecture-semantic-redraw.excalidraw"), "utf8"));
    expect(semantic.type).toBe("excalidraw");
    expect(semantic.elements.length).toBeGreaterThan(0);
    expect(Object.keys(semantic.files).length).toBeGreaterThan(0);
    // The canonical semantic redraw must draw the real Locus skill chain, not an
    // abstract conversion pipeline: concrete skill cards, phase sections, and a
    // durable-surfaces band.
    const semanticJson = JSON.stringify(semantic.elements);
    expect(semanticJson).toContain("Locus skill chain semantic redraw");
    expect(semanticJson).toContain("$locus-dev");
    expect(semanticJson).toContain("$c4-diagrams");
    expect(semanticJson).toContain("Durable state and runtime surfaces");
  });

  it("renders a data-only tree spec", () => {
    const root = mkdtempSync(join(tmpdir(), "locus-draw-tree-spec-"));
    const outPath = join(root, "plan-todo-session-tree.excalidraw");
    expect(main(["tree-spec", "tests/fixtures/authoring/plan_todo_tree_spec.json", "--out", outPath])).toBe(0);

    const data = JSON.parse(readFileSync(outPath, "utf8"));
    expect(data.type).toBe("excalidraw");
    expect(data.elements.length).toBeGreaterThan(0);
    expect(Object.keys(data.files).length).toBeGreaterThan(0);
    const allText = (data.elements as Array<{ type?: string; text?: string }>)
      .filter((el) => el.type === "text" && typeof el.text === "string")
      .map((el) => el.text!.replace(/\s+/g, " "))
      .join("\n");
    expect(allText).toContain("Session sharedState");
    expect(allText).toContain("session_start hook");
  });

  it("selects a two-sided roadmap via JSON and overrides auto from the CLI", () => {
    const dir = mkdtempSync(join(tmpdir(), "locus-draw-roadmap-"));
    const input = join(dir, "topics.json");
    const output = join(dir, "topics.excalidraw");
    const root = { id: "topic", title: "Topic", children: [
      { id: "a", title: "Alpha" }, { id: "b", title: "Beta" },
    ] };
    try {
      for (const layout of ["roadmap-tree", "auto"]) {
        writeFileSync(input, JSON.stringify({ title: "Skills", root, layout }));
        const args = layout === "auto" ? ["--layout", "roadmap-tree"] : [];
        expect(main(["tree-spec", input, "--out", output, ...args])).toBe(0);
        const { elements } = JSON.parse(readFileSync(output, "utf8"));
        const x = (label: string) => elements.find((e: { text?: string }) => e.text === label).x;
        expect(x("Alpha")).toBeLessThan(x("Topic"));
        expect(x("Beta")).toBeGreaterThan(x("Topic"));
        const [heading] = elements;
        const frames = elements.filter((e: { type: string }) => e.type === "rectangle");
        const left = Math.min(...frames.map((e: { x: number }) => e.x));
        const right = Math.max(...frames.map((e: { x: number; width: number }) => e.x + e.width));
        expect(heading.x + heading.width / 2).toBeCloseTo((left + right) / 2);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("rejects unknown options, missing values, and extra arguments with a usage error", () => {
    const root = mkdtempSync(join(tmpdir(), "locus-draw-cli-usage-"));
    const treeOut = join(root, "tree.excalidraw");
    const redrawOut = join(root, "redraw.excalidraw");
    const spec = "tests/fixtures/authoring/plan_todo_tree_spec.json";
    expect(main(["tree-spec", spec, "--out", treeOut, "--png", join(root, "tree.png")])).toBe(2);
    expect(main(["tree-spec", spec, "--out"])).toBe(2);
    expect(main(["tree-spec", spec, "extra.json", "--out", treeOut])).toBe(2);
    expect(main(["tree-spec", spec, "--out", treeOut, "--layout", "diagonal"])).toBe(2);
    expect(existsSync(treeOut)).toBe(false);
    expect(main(["semantic-redraw-spec", spec, "--out", redrawOut, "--png", join(root, "redraw.png")])).toBe(2);
    expect(existsSync(redrawOut)).toBe(false);
    expect(main(["example", "locus-draw-architecture", "--png"])).toBe(2);
    expect(main(["tree-spec", "--help"])).toBe(0);
  });

  it("renders a data-only semantic redraw spec", () => {
    const root = mkdtempSync(join(tmpdir(), "locus-draw-semantic-redraw-cli-"));
    const specPath = join(root, "semantic-redraw.json");
    const outPath = join(root, "semantic-redraw.excalidraw");
    writeFileSync(specPath, JSON.stringify({
      title: "Weak model semantic redraw",
      subtitle: "JSON spec rendered by CLI.",
      layout: { type: "sections", density: "compact" },
      sections: [
        {
          id: "source",
          title: "1. Source",
          order: 1,
          cards: [
            { id: "repo", title: "Repository", iconId: "server_stack", bullets: ["source folders"] },
            { id: "scripts", title: "scripts", iconId: "tool_call", bullets: ["automation commands"] },
          ],
        },
        {
          id: "runtime",
          title: "2. Runtime",
          order: 2,
          cards: [
            { id: "package", title: "package API", iconId: "data_catalog", bullets: ["shared helpers"] },
          ],
        },
      ],
      edges: [
        { from: "repo", to: "scripts", direction: "top-down", kind: "support", label: "contains" },
        { from: "repo", to: "package", direction: "left-to-right", kind: "primary", label: "publishes" },
      ],
    }), "utf8");

    expect(main(["semantic-redraw-spec", specPath, "--out", outPath])).toBe(0);
    const data = JSON.parse(readFileSync(outPath, "utf8"));
    expect(data.type).toBe("excalidraw");
    expect(data.elements.length).toBeGreaterThan(0);
    expect(Object.keys(data.files).length).toBeGreaterThan(0);
    expect(JSON.stringify(data.elements)).toContain("Weak model semantic redraw");
    expect(JSON.stringify(data.elements)).toContain("automation commands");
  });

  it("can fail semantic redraw specs on edge direction mismatch in strict mode", () => {
    const root = mkdtempSync(join(tmpdir(), "locus-draw-semantic-redraw-strict-"));
    const specPath = join(root, "semantic-redraw.json");
    const outPath = join(root, "semantic-redraw.excalidraw");
    writeFileSync(specPath, JSON.stringify({
      title: "Weak model semantic redraw",
      layout: { type: "sections", density: "compact" },
      sections: [
        {
          id: "source",
          title: "1. Source",
          order: 1,
          cards: [{ id: "repo", title: "Repository", iconId: "server_stack", bullets: ["source folders"] }],
        },
        {
          id: "runtime",
          title: "2. Runtime",
          order: 2,
          cards: [
            { id: "package", title: "package API", iconId: "data_catalog", bullets: ["shared helpers"] },
            { id: "worker", title: "Worker", iconId: "robot_agent", bullets: ["runtime agent"] },
          ],
        },
      ],
      edges: [
        { from: "package", to: "repo", direction: "left-to-right", kind: "feedback", label: "bad direction" },
      ],
    }), "utf8");

    expect(main(["semantic-redraw-spec", specPath, "--out", outPath])).toBe(0);
    expect(main(["semantic-redraw-spec", specPath, "--out", outPath, "--strict-edge-directions"])).toBe(1);
  });
});

describe("authoring scripts", () => {
  it("writes valid Excalidraw scenes from supported API composition", () => {
    const root = mkdtempSync(join(tmpdir(), "locus-draw-authoring-"));
    try {
      for (const script of ["basic_scene", "diagram_workflow", "publishing_graphspec"]) {
        const output = join(root, script + ".excalidraw");
        const source = join("tests", "fixtures", "authoring", script + ".ts");
        const result = spawnSync(join(process.cwd(), "node_modules", ".bin", "tsx"), [source, output], {
          cwd: process.cwd(),
          encoding: "utf8",
        });
        expect(result.status, `${script}\n${result.stderr}`).toBe(0);
        const scene = JSON.parse(readFileSync(output, "utf8"));
        expect(scene.type).toBe("excalidraw");
        expect(scene.elements.length).toBeGreaterThan(0);
        if (script === "basic_scene") expect(Object.keys(scene.files).length).toBeGreaterThan(0);
        if (script === "publishing_graphspec") {
          expect(JSON.stringify(scene.elements)).toContain("Document publishing - one release pass");
        }
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
