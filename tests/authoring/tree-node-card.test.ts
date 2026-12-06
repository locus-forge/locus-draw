import { describe, expect, it } from "vitest";
import { AssetRegistry, Scene, SCENE_EPOCH, layout } from "../../src/index.js";
import { Bounds, elementBounds, type ElementLike, type PlacedBlock } from "../../src/authoring/bounds.js";
import { getElementMeta } from "../../src/authoring/htmlMeta.js";

function boxesOverlap(a: Bounds, b: Bounds, eps = 0.5): boolean {
  return (
    a.left < b.right - eps
    && a.right > b.left + eps
    && a.top < b.bottom - eps
    && a.bottom > b.top + eps
  );
}

function assertCleanIconCardBlock(block: PlacedBlock, minHeight: number): void {
  const frame = block.elements[0];
  expect(frame?.type).toBe("rectangle");
  expect(block.bindingTarget).toBe(frame);

  // Ordinary editable elements only, all sharing a group id.
  const frameGroups = Array.isArray(frame.groupIds) ? (frame.groupIds as string[]) : [];
  expect(frameGroups.length).toBeGreaterThan(0);
  const sharedGroupId = frameGroups[frameGroups.length - 1];
  for (const el of block.elements) {
    expect(["rectangle", "text", "image"]).toContain(el.type);
    expect(el.groupIds).toContain(sharedGroupId);
  }

  const frameBox = elementBounds(frame);
  expect(block.bounds.height).toBeGreaterThanOrEqual(minHeight - 0.5);

  const icon = block.elements.find((el) => el.type === "image");
  expect(icon).toBeDefined();
  const iconBox = elementBounds(icon!);

  const texts = block.elements.filter((el) => el.type === "text");
  expect(texts.length).toBeGreaterThanOrEqual(1);
  // Title element preserves textRole: "title" metadata.
  expect(getElementMeta(texts[0])?.textRole).toBe("title");

  // Icon sits inside frame padding and strictly left of all texts.
  expect(iconBox.left).toBeGreaterThanOrEqual(frameBox.left + 15);
  expect(iconBox.top).toBeGreaterThanOrEqual(frameBox.top + 15);
  expect(iconBox.bottom).toBeLessThanOrEqual(frameBox.bottom - 15);

  const textBoxes: Bounds[] = [];
  for (const text of texts) {
    const tb = elementBounds(text);
    textBoxes.push(tb);
    expect(tb.left).toBeGreaterThanOrEqual(iconBox.right + 10);
    expect(tb.right).toBeLessThanOrEqual(frameBox.right - 15);
    expect(tb.top).toBeGreaterThanOrEqual(frameBox.top + 15);
    expect(tb.bottom).toBeLessThanOrEqual(frameBox.bottom - 15);
    expect(boxesOverlap(iconBox, tb)).toBe(false);
  }

  // Texts stack vertically without overlapping one another.
  for (let i = 1; i < textBoxes.length; i += 1) {
    expect(boxesOverlap(textBoxes[i - 1], textBoxes[i])).toBe(false);
    expect(textBoxes[i].top).toBeGreaterThanOrEqual(textBoxes[i - 1].bottom - 0.5);
  }
}

describe("tree and processFlow migration to nodeCard left-column cards", () => {
  it("keeps icon, wrapped title, and bullets non-overlapping in layout.tree (including wide-tree)", () => {
    const scene = new Scene({
      style: "handwritten",
      seed: 201,
      now: SCENE_EPOCH,
      assetRegistry: AssetRegistry.bundled(),
    });
    const spec: layout.TreeLayoutSpec = {
      root: {
        id: "coordinator",
        title: "sharedState (in-memory singleton coordinator)",
        iconId: "memory_database",
        bullets: [
          "Tracks active plans, retries, and tool permissions",
          "Persists checkpoints across restart boundaries",
        ],
        children: [
          {
            id: "planner",
            title: "Deterministic Execution Planner",
            iconId: "agent_planner",
            bullets: [
              "Validates dependency ordering before launch",
              "Splits multi-stage tasks into parallel waves",
            ],
          },
          {
            id: "empty_leaf",
            title: "Short Leaf With No Bullets",
            iconId: "model_refresh",
          },
        ],
      },
    };

    const diagram = layout.tree(scene, spec, { x: 40, y: 40, nodeWidth: 260, nodeHeight: 112 });
    for (const block of Object.values(diagram.nodes)) {
      assertCleanIconCardBlock(block, 112);
    }

    // Wrapped title on root expands cleanly without overlapping icon or bullets.
    const rootTitle = diagram.nodes.coordinator.elements.find((el) => el.type === "text") as ElementLike;
    expect(String(rootTitle.text)).toContain("\n");
    // Empty-bullet leaf still centers icon and title cleanly at minHeight.
    expect(diagram.nodes.empty_leaf.bounds.height).toBe(112);

    // wide-tree plan also flows through measureTreeNode -> nodeCard.
    const wideScene = new Scene({ seed: 202, assetRegistry: AssetRegistry.bundled() });
    const chainSpec: layout.TreeLayoutSpec = {
      root: {
        id: "s1",
        title: "Stage 1: Ingest external documentation bundles",
        iconId: "news_document",
        bullets: ["Normalizes markdown headings and anchors"],
        children: [{
          id: "s2",
          title: "Stage 2: Compile runtime knowledge pack",
          iconId: "etl_pipeline_dag",
          bullets: ["Extracts typed facts with provenance ids"],
          children: [{
            id: "s3",
            title: "Stage 3: Ground prompt context window",
            iconId: "rag_retriever",
            bullets: ["Selects highest-signal passages"],
            children: [{
              id: "s4",
              title: "Stage 4: Generate candidate responses",
              iconId: "llm_chat",
              bullets: ["Enforces structured JSON schema"],
              children: [{
                id: "s5",
                title: "Stage 5: Verify quality gate",
                iconId: "data_quality_check",
                bullets: ["Rejects unsupported claims"],
              }],
            }],
          }],
        }],
      },
    };
    const plan = layout.planTreeLayout(chainSpec, { x: 40, y: 40 }, "auto");
    expect(plan.family).toBe("wide-tree");
    const wideDiagram = layout.tree(wideScene, chainSpec, plan.options);
    for (const block of Object.values(wideDiagram.nodes)) {
      assertCleanIconCardBlock(block, plan.options.nodeHeight ?? 120);
    }
  });

  it("keeps icon, wrapped title, and bullets non-overlapping in layout.horizontalTree card mode", () => {
    const scene = new Scene({
      style: "handwritten",
      seed: 203,
      now: SCENE_EPOCH,
      assetRegistry: AssetRegistry.bundled(),
    });
    const diagram = layout.horizontalTree(scene, {
      root: {
        id: "arch",
        title: "Advanced Large Language Model Architectures",
        iconId: "brain_ai",
        bullets: ["Compares adaptation and retrieval strategies"],
        children: [
          {
            id: "adapt",
            title: "Domain Adaptation Pipeline",
            iconId: "model_training",
            bullets: ["Continual pretraining", "Low-rank adapter tuning"],
            children: [
              { id: "cpt", title: "CPT", iconId: "model_refresh" },
              { id: "lora", title: "LoRA Fine-Tuning", iconId: "optimization_sliders" },
            ],
          },
          {
            id: "search",
            title: "Hybrid Retrieval Engine",
            iconId: "rag_retriever",
            bullets: ["BM25 + dense embeddings"],
          },
        ],
      },
    }, {
      x: 40,
      y: 40,
      nodeWidth: 260,
      nodeHeight: 96,
      levelGap: 72,
      siblingGap: 32,
      leafGap: 18,
    });

    for (const block of Object.values(diagram.nodes)) {
      assertCleanIconCardBlock(block, 96);
    }
    expect(diagram.nodes.adapt.bounds.left).toBeGreaterThan(diagram.nodes.arch.bounds.right);
    expect(diagram.nodes.cpt.bounds.left).toBeGreaterThan(diagram.nodes.adapt.bounds.right);
    expect(diagram.nodes.lora.bounds.top - diagram.nodes.cpt.bounds.bottom).toBeCloseTo(18);
  });

  it("keeps icon, wrapped title, and bullets non-overlapping in layout.processFlow", () => {
    const scene = new Scene({
      style: "handwritten",
      seed: 204,
      now: SCENE_EPOCH,
      assetRegistry: AssetRegistry.bundled(),
    });
    const diagram = layout.processFlow(scene, {
      root: {
        id: "ingest",
        title: "Ingest Webhook Event Stream",
        iconId: "api_connector",
        bullets: ["Verifies HMAC signatures", "Deduplicates delivery ids"],
        children: [{
          id: "enrich",
          title: "Enrich Customer Account Context",
          iconId: "knowledge_graph",
          bullets: ["Resolves tenant routing policies and quota limits"],
          children: [{
            id: "dispatch",
            title: "Dispatch Worker Job",
            iconId: "function_router",
            bullets: [],
            children: [{
              id: "audit",
              title: "Persist Immutable Audit Trail",
              iconId: "audit_log",
              bullets: ["Writes signed receipt", "Updates SLA telemetry"],
            }],
          }],
        }],
      },
    }, {
      x: 40,
      y: 60,
      nodeWidth: 300,
      nodeHeight: 118,
      columns: 2,
    });

    expect(diagram.primaryEdges).toHaveLength(3);
    for (const block of Object.values(diagram.nodes)) {
      assertCleanIconCardBlock(block, 118);
    }
    // Row 0 goes left-to-right, row 1 snakes right-to-left.
    expect(diagram.nodes.enrich.bounds.left).toBeGreaterThan(diagram.nodes.ingest.bounds.right);
    expect(diagram.nodes.dispatch.bounds.top).toBeGreaterThan(diagram.nodes.enrich.bounds.bottom);
    expect(diagram.nodes.audit.bounds.right).toBeLessThan(diagram.nodes.dispatch.bounds.left);
  });

  it("preserves legacy layout.iconPanel / icon_panel and layout.node for backward compatibility", () => {
    const scene = new Scene({ seed: 205, assetRegistry: AssetRegistry.bundled() });
    const legacy = layout.iconPanel(scene, 20, 20, 260, 120, {
      title: "Legacy Panel",
      iconId: "api_connector",
      bullets: ["first", "second"],
    });
    const alias = layout.icon_panel(scene, 320, 20, 260, 120, {
      title: "Alias Panel",
      iconId: "api_connector",
      bullets: [],
    });
    const nodeBlock = layout.node(scene, {
      title: "Legacy Node",
      iconId: "agent_planner",
      bullets: ["keeps compatibility"],
      x: 20,
      y: 200,
    });

    expect(legacy.bindingTarget).toBe(legacy.elements[0]);
    expect(alias.bindingTarget).toBe(alias.elements[0]);
    expect(nodeBlock.bindingTarget).toBe(nodeBlock.elements[0]);
    expect(legacy.elements.some((el) => el.type === "image")).toBe(true);
    expect(alias.elements.some((el) => el.type === "image")).toBe(true);
    expect(nodeBlock.elements.some((el) => el.type === "image")).toBe(true);
  });

  it("forwards TreeNodeSpec.color, supports mixed icon/iconless tree nodes, and requires iconId in processFlow", () => {
    const scene = new Scene({ seed: 206, assetRegistry: AssetRegistry.bundled() });
    const diagram = layout.tree(scene, {
      root: {
        id: "root",
        title: "Colored Root",
        iconId: "memory_database",
        color: "added",
        bullets: ["Uses semantic ColorRole"],
        children: [
          {
            id: "hex_child",
            title: "Hex Colored Child",
            iconId: "agent_planner",
            color: "#0ea5e9",
            bullets: ["Uses explicit hex stroke"],
          },
          {
            id: "pill_child",
            title: "Iconless Compact Pill",
          },
        ],
      },
    }, { x: 20, y: 20, nodeWidth: 260, nodeHeight: 110 });

    assertCleanIconCardBlock(diagram.nodes.root, 110);
    assertCleanIconCardBlock(diagram.nodes.hex_child, 110);
    expect(getElementMeta(diagram.nodes.root.elements[0])?.role).toBe("added");
    expect(diagram.nodes.hex_child.elements[0].strokeColor).toBe("#0ea5e9");
    expect(diagram.nodes.pill_child.elements.some((el) => el.type === "image")).toBe(false);
    expect(diagram.nodes.pill_child.bindingTarget).toBe(diagram.nodes.pill_child.elements[0]);

    const pfScene = new Scene({ seed: 207, assetRegistry: AssetRegistry.bundled() });
    expect(() => layout.processFlow(pfScene, {
      root: { id: "missing_icon", title: "No Icon" },
    })).toThrow(/requires iconId/);
  });
});
