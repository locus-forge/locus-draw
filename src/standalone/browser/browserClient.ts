import "@excalidraw/excalidraw/index.css";
import { toDrawing, type DiagramSource } from "../../source/index.js";
import { buildScene, needsLayoutEngines } from "../../scene/index.js";
import { convertScene } from "../../scene/browser.js";
import { createLayoutRuntime } from "../../graph-layout/engines.js";
import { inspectPresentation } from "../../geometry/index.js";
import { renderScenePng } from "./renderScenePng.js";
async function buildPage(source: Readonly<DiagramSource>, style?: "default" | "handwritten") {
  const input = toDrawing(source);
  const runtime = needsLayoutEngines(input)
    ? await createLayoutRuntime({
        avoidWasmUrl: new URL("/layout-runtime/libavoid.wasm", location.href)
          .href,
      })
    : undefined;
  const build = buildScene(input, { runtime, style });
  if (build.diagnostics.some((item) => item.severity === "error"))
    throw Object.assign(new Error("Layout failed."), {
      diagnostics: build.diagnostics,
    });
  const scene = await convertScene(build);
  const { restore } = await import("@excalidraw/excalidraw");
  await document.fonts.ready;
  const restored = restore(structuredClone(scene), null, null, {
    repairBindings: true,
    refreshDimensions: true,
  });
  const result = {
    ...scene,
    elements: restored.elements,
    appState: { ...scene.appState },
    files: restored.files,
  };
  const admission = inspectPresentation(input, {
    elements: result.elements,
    geometry: build.geometry,
  }, {
    baseline: { elements: scene.elements, geometry: build.geometry },
  });
  if (!admission.valid) {
    throw Object.assign(
      new Error("Official restore changed presentation geometry."),
      { diagnostics: admission.diagnostics },
    );
  }
  const { png, pngBytes } = await renderScenePng(result, 24);
  return {
    scene: result,
    png,
    diagnostics: build.diagnostics,
    checks: {
      officialScene: true,
      officialRestore: true,
      rendererVersion: "0.18.1",
      elements: result.elements.length,
      pngBytes,
    },
  };
}
window.EXCALIDRAW_ASSET_PATH = "/";
window.__drawBuild = buildPage;
window.__drawExport = async (scene) => (await import("./exportDrawingBrowser.js")).exportDrawingScene(scene);
window.__drawTransfer = async (page) =>
  (await import("../../plantuml-transfer/browser.js")).exportTransferPage(page);

declare global {
  interface Window {
    __drawBuild: typeof buildPage;
    __drawExport: typeof import("./exportDrawingBrowser.js").exportDrawingScene;
    __drawTransfer: typeof import("../../plantuml-transfer/browser.js").exportTransferPage;
  }
}
