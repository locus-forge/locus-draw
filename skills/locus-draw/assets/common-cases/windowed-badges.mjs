import { Scene, SCENE_EPOCH, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ style: "handwritten", seed: 702, now: SCENE_EPOCH, background: "#ffffff" });
const ink = "#0f172a";
const muted = "#475569";

scene.text(32, 22, "Repository Walkthrough — Windowed Badges", { size: 24, color: ink });
scene.text(32, 54, "Numbered badges replace crossing arrows for dense trees or annotated panes", { size: 13.5, color: muted });

const tree = layout.indentedTree(scene, {
  id: "root",
  name: "locus-draw/",
  kind: "folder",
  children: [
    { id: "package-json", name: "package.json", kind: "file", badge: 1 },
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
            { id: "cli-entry", name: "locus-draw.ts", kind: "file", badge: 2 },
          ],
        },
        {
          id: "src-authoring",
          name: "authoring/",
          kind: "folder",
          children: [
            { id: "scene-ts", name: "scene.ts", kind: "file", badge: 3 },
            { id: "layout-ts", name: "layout.ts", kind: "file" },
            { id: "primitives-ts", name: "primitives.ts", kind: "file" },
          ],
        },
        { id: "plantuml-transfer", name: "plantuml-transfer/", kind: "folder", badge: 4 },
        { id: "standalone", name: "standalone/", kind: "folder" },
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
            { id: "skill-md", name: "SKILL.md", kind: "file", badge: 5 },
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
        { id: "build-catalog", name: "build-skill-catalog.mjs", kind: "file", badge: 6 },
      ],
    },
  ],
}, { framed: false, width: 396, rowHeight: 35, highlightStyle: "band" });

const explorer = layout.windowFrame(scene, tree.block, {
  x: 32,
  y: 94,
  width: 420,
  title: "Repository Explorer",
  chip: "locus-draw/",
});

const railX = explorer.bounds.right + 36;
const railWidth = 530;
const headerDividerY = explorer.bounds.top + 42;
scene.text(railX, explorer.bounds.top + 10, "Key files & directories", { size: 17, color: ink });
scene.text(railX + railWidth - 138, explorer.bounds.top + 13, "Match badges 1–6", {
  size: 12.5,
  color: muted,
  width: 138,
  align: "right",
});
scene.line([[railX, headerDividerY], [railX + railWidth, headerDividerY]], {
  color: "#e2e8f0",
  strokeWidth: 1,
  roughness: 0,
  roundness: null,
});

const cardsTop = headerDividerY + 14;
layout.calloutRail(scene, [
  {
    number: 1,
    title: "Package contract",
    path: "package.json",
    body: "Defines public exports, CLI bin path, and check scripts.",
  },
  {
    number: 2,
    title: "CLI entry point",
    path: "src/bin/locus-draw.ts",
    body: "Executable entry compiled into dist/bin/ for build and settings commands.",
  },
  {
    number: 3,
    title: "Public Scene API",
    path: "src/authoring/scene.ts",
    body: "Core primitives, styles, and scene.export() to Excalidraw, PNG, and SVG.",
  },
  {
    number: 4,
    title: "PlantUML transfer",
    path: "src/plantuml-transfer/",
    body: "Converts PlantUML layouts into editable Excalidraw scenes with grid overrides.",
  },
  {
    number: 5,
    title: "Agent routing card",
    path: "skills/locus-draw/SKILL.md",
    body: "Guides agents from reader question to diagram type, route, and style.",
  },
  {
    number: 6,
    title: "Catalog generator",
    path: "scripts/build-skill-catalog.mjs",
    body: "Builds the offline HTML comparison catalog from shipped type references.",
  },
], {
  x: railX,
  y: cardsTop,
  width: railWidth,
  connect: false,
  targetHeight: explorer.bounds.bottom - cardsTop,
  cardBorder: "#cbd5e1",
  showPathPill: true,
});

layout.pill(scene, railX + railWidth - 156, 28, "16 paths · 6 key notes", {
  fontSize: 12,
  color: "#93c5fd",
  backgroundColor: "#eff6ff",
  textColor: "#1d4ed8",
});

await scene.export(process.argv[2] ?? "out/windowed-badges", { overwrite: true });
