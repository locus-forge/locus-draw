// Expose the two file rows so the parent can connect them after placement.
import { layout } from "@locus-forge/locus-draw";

export function folders(scene, idPrefix = "booking") {
  const tree = layout.indentedTree(scene, {
    id: "root", name: "booking/", kind: "folder",
    children: [
      { id: "script", name: "seat.mjs", kind: "file", highlighted: true },
      { id: "config", name: "settings.mjs", kind: "file", highlighted: true },
    ],
  }, { idPrefix, framed: false, width: 242, rowHeight: 46, fontSize: 18, highlightStyle: "band" });
  const block = layout.windowFrame(scene, tree.block, {
    x: 0, y: 0, title: "1. Choose the script", trafficLights: false, color: "#4273ad", titleColor: "#245590",
  });
  return { id: idPrefix, block, ports: { script: tree.rows.script.anchorBlock, config: tree.rows.config.anchorBlock } };
}
