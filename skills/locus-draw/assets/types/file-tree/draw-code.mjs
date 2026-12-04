import { Scene, SCENE_EPOCH, assertNativeBindings, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ style: "handwritten", seed: 701, now: SCENE_EPOCH, background: "#ffffff" });
const ink = "#0f172a";
const muted = "#475569";

scene.text(32, 24, "Locus Draw — Annotated Repository Tree", { size: 24, color: ink });
scene.text(32, 56, "Indented hierarchy on the left, bound callout rail on the right", { size: 13.5, color: muted });

const tree = layout.indentedTree(scene, {
  id: "root",
  name: "locus-draw/",
  kind: "folder",
  children: [
    { id: "package-json", name: "package.json", kind: "file", highlighted: true },
    {
      id: "src",
      name: "src/",
      kind: "folder",
      children: [
        {
          id: "src-bin",
          name: "bin/",
          kind: "folder",
          children: [
            { id: "cli-entry", name: "locus-draw.ts", kind: "file", highlighted: true },
          ],
        },
        {
          id: "src-authoring",
          name: "authoring/",
          kind: "folder",
          children: [
            { id: "scene-ts", name: "scene.ts", kind: "file", highlighted: true },
            { id: "layout-ts", name: "layout.ts", kind: "file" },
            { id: "primitives-ts", name: "primitives.ts", kind: "file" },
          ],
        },
        { id: "plantuml-transfer", name: "plantuml-transfer/", kind: "folder", highlighted: true },
      ],
    },
    {
      id: "skills",
      name: "skills/",
      kind: "folder",
      children: [
        {
          id: "skills-draw",
          name: "locus-draw/",
          kind: "folder",
          children: [
            { id: "skill-md", name: "SKILL.md", kind: "file", highlighted: true },
            { id: "skill-refs", name: "references/", kind: "folder" },
          ],
        },
      ],
    },
    {
      id: "scripts",
      name: "scripts/",
      kind: "folder",
      children: [
        { id: "build-catalog", name: "build-skill-catalog.mjs", kind: "file", highlighted: true },
      ],
    },
  ],
}, { x: 32, y: 112, rowHeight: 50, highlightStyle: "pill" });

scene.text(32, 88, "Repository structure", { size: 13, color: muted });
const railX = tree.block.bounds.right + 76;
scene.text(railX, 88, "Annotated responsibilities", { size: 13, color: muted });

layout.calloutRail(scene, [
  {
    id: "note-1",
    anchor: tree.rows["package-json"].anchorBlock,
    number: 1,
    title: "Package contract",
    body: "Defines public exports, CLI bin path, and verification scripts.",
  },
  {
    id: "note-2",
    anchor: tree.rows["cli-entry"].anchorBlock,
    number: 2,
    title: "CLI entry point",
    body: "Executable entry compiled into dist/bin/ for build and settings.",
  },
  {
    id: "note-3",
    anchor: tree.rows["scene-ts"].anchorBlock,
    number: 3,
    title: "Public Scene API",
    body: "Core primitives, styles, and scene.export() to Excalidraw and PNG.",
  },
  {
    id: "note-4",
    anchor: tree.rows["plantuml-transfer"].anchorBlock,
    number: 4,
    title: "PlantUML transfer",
    body: "Converts PlantUML layouts into editable Excalidraw scenes.",
  },
  {
    id: "note-5",
    anchor: tree.rows["skill-md"].anchorBlock,
    number: 5,
    title: "Agent routing card",
    body: "Guides agents from reader question to diagram type and route.",
  },
  {
    id: "note-6",
    anchor: tree.rows["build-catalog"].anchorBlock,
    number: 6,
    title: "Catalog generator",
    body: "Builds the offline comparison catalog from shipped references.",
  },
], { x: railX, y: tree.block.bounds.top, width: 420, minGap: 12, bindings: true, showPathPill: false });

const legendY = 58;
const legendX = railX + 185;
layout.folderGlyph(scene, legendX, legendY + 2, { size: 15 });
scene.text(legendX + 22, legendY, "Folder", { size: 12.5, color: muted });
layout.fileGlyph(scene, legendX + 86, legendY + 1, { size: 15 });
scene.text(legendX + 106, legendY, "File", { size: 12.5, color: muted });
layout.badge(scene, legendX + 148, legendY - 1, 1, { size: 18, fontSize: 10 });
scene.text(legendX + 172, legendY, "Callout", { size: 12.5, color: muted });

assertNativeBindings(scene.elements);
scene.write(process.argv[2] ?? "draw-code.excalidraw");
