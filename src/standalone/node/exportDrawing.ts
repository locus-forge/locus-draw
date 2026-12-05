import { rm } from "node:fs/promises";
import type { ExcalidrawSceneObject } from "../../authoring/scene.js";
import { withExportPage, type BrowserOptions } from "./exportSession.js";
import { publish } from "./publish.js";

export async function exportDrawing(
  scene: ExcalidrawSceneObject,
  outDir: string,
  { chromiumPath, timeoutMs = 60000, svg, overwrite }: BrowserOptions & { svg?: boolean; overwrite?: boolean },
) {
  const result = await withExportPage({ chromiumPath, timeoutMs, entry: "__drawExport" }, call => call({ scene, svg }));
  const json = (value: unknown) => JSON.stringify(value, null, 2) + "\n";
  if (overwrite) {
    await rm(outDir, { recursive: true, force: true });
  }
  await publish(outDir, [
    ["scene.excalidraw", json(result.scene)],
    ["scene.png", Buffer.from(result.png, "base64")],
    ...(result.svg === undefined ? [] : [["scene.svg", result.svg] as const]),
    ["diagnostics.json", json({ checks: result.checks, diagnostics: result.diagnostics })],
  ]);
}
