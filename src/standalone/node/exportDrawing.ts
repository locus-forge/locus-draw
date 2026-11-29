import type { ExcalidrawSceneObject } from "../../authoring/scene.js";
import { withExportPage, type BrowserOptions } from "./exportSession.js";
import { publish } from "./publish.js";

export async function exportDrawing(scene: ExcalidrawSceneObject, outDir: string, { chromiumPath, timeoutMs = 60000 }: BrowserOptions) {
  const result = await withExportPage({ chromiumPath, timeoutMs, entry: "__drawExport" }, call => call(scene));
  const json = (value: unknown) => JSON.stringify(value, null, 2) + "\n";
  await publish(outDir, [
    ["scene.excalidraw", json(result.scene)],
    ["scene.png", Buffer.from(result.png, "base64")],
    ["diagnostics.json", json({ checks: result.checks, diagnostics: result.diagnostics })],
  ]);
}
