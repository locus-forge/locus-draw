// Test page for the PlantUML transfer: the official Excalidraw 0.18.1 editor,
// the package's browser conversion, restore, save and reopen. Bundled by
// tests/plantuml-transfer/browser.test.ts with Vite; never shipped.
import React from "react";
import { createRoot } from "react-dom/client";
import { Excalidraw, loadFromBlob, restore, serializeAsJSON } from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import { convertTransferScene, exportTransferPage } from "../../src/plantuml-transfer/browser.js";

window.EXCALIDRAW_ASSET_PATH = "/";
let api;
const ready = new Promise((resolveReady) => {
  createRoot(document.querySelector("#editor")).render(React.createElement(Excalidraw, {
    excalidrawAPI: (value) => {
      api = value;
      resolveReady();
    },
  }));
});

const plain = (elements) => JSON.parse(JSON.stringify(elements));
const RESTORE = { repairBindings: true, refreshDimensions: true };

/** Convert, restore and install one page; report the scene before and after restore. */
window.__transferLoad = async (page) => {
  await ready;
  await document.fonts.ready;
  const converted = await convertTransferScene(page);
  const restored = restore(structuredClone(converted), null, null, RESTORE);
  api.updateScene({
    elements: restored.elements,
    appState: { ...restored.appState, scrollX: 300, scrollY: 200, zoom: { value: 1 }, viewModeEnabled: false },
  });
  api.addFiles(Object.values(restored.files ?? {}));
  await new Promise((resolveFrame) => requestAnimationFrame(() => requestAnimationFrame(resolveFrame)));
  return { converted: plain(converted.elements), restored: plain(restored.elements) };
};

window.__transferState = () => plain(api.getSceneElements());

/** Scene-to-viewport mapping, so the test can point at an element. */
window.__transferView = () => {
  const { scrollX, scrollY, zoom, offsetLeft, offsetTop, selectedElementIds } = api.getAppState();
  return { scrollX, scrollY, zoom: zoom.value, offsetLeft, offsetTop, selected: Object.keys(selectedElementIds) };
};

/** Save through the official serializer, clear the editor, reopen through the official loader. */
window.__transferReopen = async () => {
  const saved = serializeAsJSON(api.getSceneElements(), api.getAppState(), api.getFiles(), "local");
  api.updateScene({ elements: [] });
  const reopened = await loadFromBlob(new Blob([saved], { type: "application/json" }), null, null);
  api.updateScene({ elements: reopened.elements });
  return { saved: plain(JSON.parse(saved).elements), reopened: plain(api.getSceneElements()) };
};

/** The build export: the restored scene and its PNG, as `locus-draw build` publishes them. */
window.__transferExport = (page) => exportTransferPage(page);

// Open the bytes published by Scene.export in the actual editor.
window.__openDrawingFile = async (json) => {
  await ready;
  const scene = await loadFromBlob(new Blob([json], { type: "application/json" }), null, null);
  api.updateScene({ elements: scene.elements, appState: { scrollX: -900, scrollY: -100, zoom: { value: 1 }, selectedElementIds: {} } });
  api.addFiles(Object.values(scene.files ?? {}));
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
};
