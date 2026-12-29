// Run this file to draw the reservation alone, or import it as part of the walkthrough.
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Scene, SCENE_EPOCH, layout } from "@locus-forge/locus-draw";
import { holdMinutes } from "./settings.mjs";

export function reservation(scene) {
  const start = scene.elements.length;
  const card = { fontSize: 19, height: 54, paddingX: 18, cornerRadius: 12, textColor: "#162d47" };
  const pick = layout.pill(scene, 0, 70, "Pick seat", {
    ...card, color: "#6484a0", backgroundColor: "#eff5fb",
  });
  const hold = layout.pill(scene, pick.bounds.right + 56, 70, `Hold for ${holdMinutes} min`, {
    ...card, color: "#265cbd", backgroundColor: "#e3edff",
  });
  const x = hold.bounds.right + 145;
  const book = layout.pill(scene, x, 0, "Book seat", {
    ...card, color: "#15745d", backgroundColor: "#ddf6ea",
  });
  const release = layout.pill(scene, x, 140, "Release seat", {
    ...card, color: "#a96014", backgroundColor: "#fff0db",
  });
  const edge = { bindings: true, color: "#405d7c", strokeWidth: 2 };
  layout.connect(scene, pick, hold, edge);
  for (const [target, slot, label] of [[book, 0.25, "Paid"], [release, 0.75, "Time up"]]) {
    layout.connect(scene, hold, target, {
      ...edge, from: { side: "right", slot }, to: "left", path: "orthogonal", cornerRadius: 12,
    });
    scene.text(x - 140, target.bounds.centerY - 10, label, { size: 16, color: edge.color });
  }
  return scene.group(scene.elements.slice(start));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const scene = new Scene({ style: "default", seed: 42, now: SCENE_EPOCH });
  reservation(scene);
  await scene.export(process.argv[2] ?? "out");
}
