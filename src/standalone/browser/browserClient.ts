import "@excalidraw/excalidraw/index.css";

window.EXCALIDRAW_ASSET_PATH = "/";
window.__drawExport = async (input) => (await import("./exportDrawingBrowser.js")).exportDrawingScene(input);

declare global {
  interface Window {
    __drawExport: typeof import("./exportDrawingBrowser.js").exportDrawingScene;
  }
}
