import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Scene, SCENE_EPOCH, assertNativeBindings, layout } from "@locus-forge/locus-draw";

const here = dirname(fileURLToPath(import.meta.url));

export function buildDrawLibraryTreeScene() {
  const scene = new Scene({
    style: "handwritten",
    seed: 711,
    now: SCENE_EPOCH,
    background: "#ffffff",
  });
  const ink = "#0f172a";
  const muted = "#475569";

  scene.text(32, 24, "Locus Draw Library — Portable Directory Layout", { size: 24, color: ink });
  scene.text(
    32,
    56,
    "Same folder structure for ~/.locus-draw/library/, .locus/draw/library/, Git repos, and npm packages",
    { size: 13.5, color: muted },
  );

  const tree = layout.indentedTree(
    scene,
    {
      id: "root",
      name: "draw-library/",
      kind: "folder",
      children: [
        { id: "manifest", name: "library.json", kind: "file", highlighted: true },
        { id: "skill", name: "SKILL.md", kind: "file", highlighted: true },
        {
          id: "components",
          name: "components/",
          kind: "folder",
          children: [
            { id: "cards", name: "cards.mjs", kind: "file", highlighted: true },
            { id: "connectors", name: "connectors.mjs", kind: "file" },
            { id: "frames", name: "frames.mjs", kind: "file" },
          ],
        },
        {
          id: "themes",
          name: "themes/",
          kind: "folder",
          children: [
            { id: "theme-file", name: "team.mjs", kind: "file", highlighted: true },
          ],
        },
        {
          id: "packs",
          name: "packs/",
          kind: "folder",
          children: [
            {
              id: "pack-dir",
              name: "<pack-name>/",
              kind: "folder",
              highlighted: true,
              children: [
                { id: "pack-manifest", name: "manifest.json", kind: "file" },
                { id: "pack-svg", name: "svg/", kind: "folder" },
                { id: "pack-png", name: "*.png", kind: "file" },
              ],
            },
          ],
        },
        {
          id: "examples",
          name: "examples/",
          kind: "folder",
          children: [
            { id: "demo", name: "demo.mjs", kind: "file", highlighted: true },
          ],
        },
      ],
    },
    { x: 32, y: 112, rowHeight: 48, highlightStyle: "pill" },
  );

  scene.text(32, 88, "Library folder", { size: 13, color: muted });
  const railX = tree.block.bounds.right + 76;
  scene.text(railX, 88, "Responsibilities", { size: 13, color: muted });

  layout.calloutRail(
    scene,
    [
      {
        id: "note-1",
        anchor: tree.rows.manifest.anchorBlock,
        number: 1,
        title: "Static manifest (required)",
        body: "Declares schemaVersion 1, guidance, packs, themes, and component metadata. Parsed without executing JS.",
      },
      {
        id: "note-2",
        anchor: tree.rows.skill.anchorBlock,
        number: 2,
        title: "Thin agent rules",
        body: "30–80 lines of domain vocabulary, colors, and component selection; Draw keeps layout and export.",
      },
      {
        id: "note-3",
        anchor: tree.rows.cards.anchorBlock,
        number: 3,
        title: "Measured components",
        body: "Plain ES functions or classes using fitCard/nodeCard and returning PlacedBlock.withBindingTarget(frame).",
      },
      {
        id: "note-4",
        anchor: tree.rows["theme-file"].anchorBlock,
        number: 4,
        title: "Frozen theme tokens",
        body: "Plain surface, ink, border, radius, and status palette constants passed via optional theme prop.",
      },
      {
        id: "note-5",
        anchor: tree.rows["pack-dir"].anchorBlock,
        number: 5,
        title: "Bundled SVG/PNG packs",
        body: "Auto-wired into locus-draw assets and AssetRegistry.fromConfig() when the library is registered.",
      },
      {
        id: "note-6",
        anchor: tree.rows.demo.anchorBlock,
        number: 6,
        title: "Runnable smoke script",
        body: "Verifies cards, icons, native bindings, and scene.export() end to end in a real scene.",
      },
    ],
    { x: railX, y: tree.block.bounds.top, width: 440, minGap: 14, bindings: true, showPathPill: false },
  );

  const legendY = 86;
  const legendX = railX + 215;
  layout.folderGlyph(scene, legendX, legendY + 2, { size: 15 });
  scene.text(legendX + 22, legendY, "Folder", { size: 12.5, color: muted });
  layout.fileGlyph(scene, legendX + 86, legendY + 1, { size: 15 });
  scene.text(legendX + 106, legendY, "File", { size: 12.5, color: muted });
  layout.badge(scene, legendX + 148, legendY - 1, 1, { size: 18, fontSize: 10 });
  scene.text(legendX + 172, legendY, "Callout", { size: 12.5, color: muted });

  assertNativeBindings(scene.elements);
  return scene;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const outArg = process.argv[2] ?? join(here, "draw-library-tree.excalidraw");
  const scene = buildDrawLibraryTreeScene();

  if (outArg.endsWith(".excalidraw")) {
    scene.write(outArg);
    console.log(`Wrote scene: ${resolve(outArg)}`);
  } else {
    const result = await scene.export(outArg, { overwrite: true });
    console.log(JSON.stringify(result, null, 2));
  }
}
