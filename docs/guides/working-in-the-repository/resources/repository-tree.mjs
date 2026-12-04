import { posix } from "node:path";
import { Scene, SCENE_EPOCH, assertNativeBindings, layout } from "@locus-forge/locus-draw";

const repository = {
  name: "locus-draw/",
  children: [
    { name: "package.json" },
    { name: "src/", children: [
      { name: "bin/" },
      { name: "cli/" },
      { name: "authoring/", children: [
        { name: "scene.ts" },
        { name: "layout.ts" },
        { name: "primitives.ts" },
      ] },
      { name: "plantuml-transfer/" },
      { name: "standalone/" },
    ] },
    { name: "skills/", children: [
      { name: "locus-draw/", children: [
        { name: "SKILL.md" },
        { name: "references/", children: [
          { name: "javascript-authoring.md" },
          { name: "js/", children: [
            { name: "type-file-tree.md" },
            { id: "omitted-js-types", name: "…", kind: "none" },
          ] },
          { name: "plantuml/" },
        ] },
        { name: "assets/", children: [
          { name: "types/", children: [
            { name: "file-tree/", children: [
              { name: "draw-code.mjs" },
              { name: "draw-code.excalidraw" },
              { name: "draw-code.png" },
            ] },
            { id: "omitted-asset-types", name: "…", kind: "none" },
          ] },
        ] },
      ] },
    ] },
    { name: "docs/", children: [
      { name: "guides/" },
      { name: "contracts/" },
      { name: "system-design/" },
    ] },
    { name: "assets/" },
    { name: "examples/" },
    { name: "tests/" },
    { name: "scripts/" },
  ],
};

const notes = [
  {
    path: "src/authoring/primitives.ts",
    title: "Drawing primitives",
    body: "Defines tree rows, file and folder icons, and callout cards. layout.ts exports these primitives.",
  },
  {
    path: "skills/locus-draw/SKILL.md",
    title: "Agent entry point",
    body: "Guides agents through diagram selection, authoring, and verification.",
    centerOffset: -14,
  },
  {
    path: "skills/locus-draw/references/js",
    title: "JavaScript type references",
    body: "23 per-diagram JavaScript reference pages with authoring instructions (e.g. type-file-tree.md).",
  },
  {
    path: "skills/locus-draw/assets/types",
    title: "Runnable type examples",
    body: "Per-type folders pairing runnable example sources with their generated scene and PNG (e.g. file-tree/).",
  },
];

const highlightedPaths = new Set(notes.map(({ path }) => path));
const ellipsisIds = [];

function toTreeNode(node, path = "") {
  const { id, name, kind, children } = node;
  if (kind === "none") {
    ellipsisIds.push(id);
    return { id, name, kind };
  }
  const nodeId = id ?? (path || "root");
  return {
    id: nodeId,
    name,
    kind,
    highlighted: highlightedPaths.has(path),
    children: children?.map((child) => {
      const childPath = child.kind === "none" ? path : posix.join(path, child.name.replace(/\/$/, ""));
      return toTreeNode(child, childPath);
    }),
  };
}

const scene = new Scene({ style: "handwritten", seed: 702, now: SCENE_EPOCH, background: "#ffffff" });

// Green tree palette
const ink = "#193540";
const muted = "#415d68";
const omission = "#6c7f88";
const treeAccent = "#246959";
const treeBorder = "#cbdcd7";

// Warm palette for the notes and their arrows
const noteHeading = "#b45309";
const noteCardBackground = "#fef6e4";
const noteCardBorder = "#dfa64b";
const noteTitleColor = "#2b1d0e";
const noteBodyColor = "#4a3723";
const arrowColor = "#b86212";

scene.text(24, 14, "Inside the Locus Draw repository", { size: 33, color: ink });
scene.text(24, 61, "Where the drawing code, agent instructions, and guides live.", { size: 18, color: muted });

const tree = layout.indentedTree(scene, toTreeNode(repository), {
  framed: false,
  width: 404,
  rowHeight: 27,
  fontSize: 17,
  indent: 22,
  paddingX: 16,
  paddingY: 2,
  highlightStyle: "band",
  highlightFill: "#edf7f3",
  highlightStroke: "#cfe4dc",
  accentColor: treeAccent,
  guideColor: "#b6c8c5",
  folderColor: "#39796b",
  folderFill: "#d7ede5",
  fileColor: "#627884",
  textColor: ink,
  highlightTextColor: treeAccent,
});

for (const id of ellipsisIds) {
  for (const el of tree.rows[id].block.elements) {
    if (el.type === "text") {
      el.strokeColor = omission;
    }
  }
}

const explorer = layout.windowFrame(scene, tree.block, {
  x: 24,
  y: 101,
  width: Math.ceil(tree.block.bounds.width) + 24,
  title: "Selected paths",
  trafficLights: false,
  titleColor: ink,
  color: treeBorder,
  backgroundColor: "#fcfefd",
  dividerColor: treeBorder,
  roughness: 0,
});

const railX = explorer.bounds.right + 78;
const railItems = notes.map((note) => {
  const row = tree.rows[note.path];
  return {
    id: note.path,
    anchor: row.anchorBlock,
    anchorY: row.centerY + (note.centerOffset ?? 0),
    title: note.title,
    body: note.body,
  };
});

const rail = layout.calloutRail(scene, railItems, {
  x: railX,
  y: explorer.bounds.top + 48,
  width: 432,
  minGap: 14,
  connect: false,
  showPathPill: false,
  cardBackground: noteCardBackground,
  cardBorder: noteCardBorder,
  titleSize: 19,
  bodySize: 17,
  titleColor: noteTitleColor,
  bodyColor: noteBodyColor,
  roughness: 0,
});

for (const item of railItems) {
  const card = rail.cards[item.id];
  const dy = Math.abs(item.anchor.bounds.centerY - card.bounds.centerY);
  layout.connect(scene, item.anchor, card, {
    from: "right",
    to: "left",
    path: dy <= 2 ? "straight" : "orthogonal",
    cornerRadius: 10,
    bindings: true,
    color: arrowColor,
    strokeWidth: 1.75,
  });
}

scene.text(railX, rail.cardList[0].bounds.top - 36, "Key paths", { size: 19, color: noteHeading });

assertNativeBindings(scene.elements);
await scene.export(process.argv[2] ?? "out/repository-tree-arrow-notes", { overwrite: true });
