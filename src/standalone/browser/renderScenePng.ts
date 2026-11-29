import { rasterDimensions } from "../../limits.js";

function base64(bytes: Uint8Array) {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 32768)
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 32768));
  return btoa(binary);
}

export async function renderScenePng(scene: Pick<Parameters<typeof import("@excalidraw/excalidraw").exportToBlob>[0], "elements" | "appState" | "files">, exportPadding: number) {
  const { exportToBlob } = await import("@excalidraw/excalidraw");
  const blob = await exportToBlob({
    elements: scene.elements,
    appState: scene.appState,
    files: scene.files,
    mimeType: "image/png",
    exportPadding,
    getDimensions: (width: number, height: number) => rasterDimensions(Math.trunc(width), Math.trunc(height), 1),
  });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return { png: base64(bytes), pngBytes: bytes.length };
}
