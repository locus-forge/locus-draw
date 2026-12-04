import { svgExportFiles } from '../../scene/svgFiles.js';
type SvgScene = Pick<Parameters<typeof import("@excalidraw/excalidraw").exportToSvg>[0], "elements" | "appState" | "files">;

export async function renderSceneSvg({ elements, appState, files }: SvgScene, exportPadding: number) {
  const { exportToSvg } = await import("@excalidraw/excalidraw");
  const svg = await exportToSvg({ elements, appState, files: svgExportFiles(files), exportPadding });
  return new XMLSerializer().serializeToString(svg) + "\n";
}
