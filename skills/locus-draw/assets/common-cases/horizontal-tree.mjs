import { AssetRegistry, Scene, SCENE_EPOCH, layout } from "@locus-forge/locus-draw";

const scene = new Scene({
  style: "handwritten",
  seed: 704,
  now: SCENE_EPOCH,
  background: "#ffffff",
  assetRegistry: AssetRegistry.bundled(),
});

scene.text(36, 22, "Locus Draw — Authoring & Export Capabilities", { size: 24, color: "#0f172a" });
scene.text(36, 54, "Conceptual horizontal hierarchy with aligned right-hand sidecar notes", { size: 13.5, color: "#475569" });

const diagram = layout.horizontalTree(scene, {
  root: {
    id: "draw",
    title: "Locus Draw",
    iconId: "multi_agent_orchestrator",
    bullets: ["Editable scenes", "PNG & SVG export"],
    children: [
      {
        id: "plantuml",
        title: "PlantUML route",
        iconId: "prompt_template",
        bullets: ["Native layout transfer", "Optional grid overrides"],
        children: [
          { id: "puml-parse", title: "Source admission", iconId: "api_connector", bullets: ["Parses LM_* tags"] },
          { id: "puml-details", title: "Attached details", iconId: "news_document", bullets: ["Links CommonMark notes"] },
        ],
      },
      {
        id: "js-api",
        title: "JavaScript API",
        iconId: "agent_planner",
        bullets: ["Programmatic scenes", "Measured layout"],
        children: [
          { id: "js-primitives", title: "Composable blocks", iconId: "function_router", bullets: ["indentedTree, calloutRail"] },
          { id: "js-templates", title: "Strict templates", iconId: "monitoring_dashboard", bullets: ["C4, sequence, heatmap"] },
        ],
      },
      {
        id: "export",
        title: "Standalone export",
        iconId: "sandbox_executor",
        bullets: ["Official Excalidraw", "Diagnostics JSON"],
      },
    ],
  },
  sidecars: [
    {
      id: "note-transfer",
      attachTo: "puml-parse",
      side: "right",
      title: "Preserves PlantUML layout",
      bullets: ["Only moves cards with explicit grid cells."],
      width: 270,
      gap: 42,
    },
    {
      id: "note-primitives",
      attachTo: "js-primitives",
      side: "right",
      title: "Reusable JS building blocks",
      bullets: ["Bind arrows natively with bindings: true."],
      width: 270,
      gap: 42,
    },
    {
      id: "note-export",
      attachTo: "export",
      side: "right",
      title: "Zero-overflow verification",
      bullets: ["Flags TEXT_WIDTH_OVERFLOW in diagnostics.json."],
      width: 270,
      gap: 42,
    },
  ],
}, {
  x: 36,
  y: 108,
  nodeWidth: 308,
  nodeHeight: 112,
  levelGap: 68,
  siblingGap: 28,
  leafGap: 20,
  reservedTopBand: 96,
});

for (const [id, block] of Object.entries(diagram.nodes)) {
  const frame = block.elements[0];
  if (!frame || frame.type !== "rectangle") continue;
  frame.fillStyle = "solid";
  frame.roundness = { type: 3, value: 12 };
  frame.backgroundColor = id === "draw" ? "#eff6ff" : id === "plantuml" || id === "js-api" || id === "export" ? "#f8fafc" : "#ffffff";
  frame.strokeColor = id === "draw" ? "#2563eb" : "#475569";
  scene.group(block.elements);
}

for (const block of Object.values(diagram.sidecars)) {
  const frame = block.elements[0];
  if (!frame || frame.type !== "rectangle") continue;
  frame.fillStyle = "solid";
  frame.roundness = { type: 3, value: 10 };
  frame.backgroundColor = "#fffbeb";
  frame.strokeColor = "#d97706";
}

await scene.export(process.argv[2] ?? "out/horizontal-tree", { overwrite: true });
