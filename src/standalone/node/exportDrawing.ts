import { rm } from "node:fs/promises";
import type { ExcalidrawSceneObject } from "../../authoring/scene.js";
import { DrawSourceError } from "../../source/errors.js";
import { BrowserLaunchError } from "./browsers.js";
import { withExportPage, type BrowserOptions } from "./exportSession.js";
import { publish } from "./publish.js";

interface ExportOptions extends BrowserOptions {
  renderer?: "auto" | "chromium" | "resvg";
  svg?: boolean;
  overwrite?: boolean;
}

async function render(scene: ExcalidrawSceneObject, { chromiumPath, timeoutMs = 60000, svg, renderer = "auto" }: ExportOptions) {
  if (!["auto", "chromium", "resvg"].includes(renderer) || (renderer === "resvg" && chromiumPath !== undefined))
    throw new DrawSourceError([{ code: "RENDERER_INVALID", path: "/renderer",
      message: "Choose auto, chromium or resvg. Only a browser can use chromiumPath." }]);

  let startupFailed = false;
  if (renderer !== "resvg") {
    try {
      return await withExportPage({ chromiumPath, timeoutMs, entry: "__drawExport" }, async (call, browser) => {
        const result = await call({ scene, svg });
        return { ...result, png: Buffer.from(result.png, "base64"),
          checks: { ...result.checks, renderer: "chromium", browserSource: browser.source } };
      });
    } catch (error) {
      if (chromiumPath !== undefined || renderer !== "auto") throw error;
      if (error instanceof BrowserLaunchError) startupFailed = true;
      else if (!(error instanceof DrawSourceError && error.diagnostics[0]?.code === "BROWSER_REQUIRED")) throw error;
    }
  }
  const { staticExport } = await import("./staticExport.js");
  const result = await staticExport(scene, svg);
  if (startupFailed) result.diagnostics.push({
    code: "BROWSER_FALLBACK_TO_RESVG", path: "/browser", severity: "warning",
    message: "The detected browser could not start. Used resvg without Excalidraw restore.",
  });
  return result;
}

export async function exportDrawing(scene: ExcalidrawSceneObject, outDir: string, options: ExportOptions) {
  const result = await render(scene, options);
  const json = (value: unknown) => JSON.stringify(value, null, 2) + "\n";
  if (options.overwrite) await rm(outDir, { recursive: true, force: true });
  await publish(outDir, [
    ["scene.excalidraw", json(result.scene)],
    ["scene.png", result.png],
    ...(result.svg === undefined ? [] : [["scene.svg", result.svg] as const]),
    ["diagnostics.json", json({ checks: result.checks, diagnostics: result.diagnostics })],
  ]);
}
