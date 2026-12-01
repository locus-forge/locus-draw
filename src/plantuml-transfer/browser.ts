import { normalizeConvertedElements } from "../presentation/conversion.js";
import { DrawSceneError } from "../presentation/errors.js";
import { loadSceneFonts } from "../scene/browser.js";
import { renderScenePng } from "../standalone/browser/renderScenePng.js";
import { renderSceneSvg } from "../standalone/browser/renderSceneSvg.js";
import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";
import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { BinaryFiles } from "@excalidraw/excalidraw/types";
import type { TransferAddress, TransferPage } from "./scene.js";

const RESTORE = { repairBindings: true, refreshDimensions: true };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Name the first element whose transferred geometry or bindings `restore` changed. */
function restoreChange(converted: readonly OrderedExcalidrawElement[], restored: readonly OrderedExcalidrawElement[]) {
  const after = new Map(restored.map((element) => [element.id, element]));
  for (const before of converted) {
    const element = after.get(before.id);
    if (!element) return `${before.id} was dropped`;
    if (element.x !== before.x || element.y !== before.y) return `${before.id} moved`;
    // Restore re-measures text; its anchored position is what must stay.
    if (before.type !== "text" && (element.width !== before.width || element.height !== before.height))
      return `${before.id} was resized`;
    if ("points" in before && before.points && !same("points" in element ? element.points : undefined, before.points))
      return `${before.id} changed its points`;
    if (bindingId(element, "startBinding") !== bindingId(before, "startBinding")
      || bindingId(element, "endBinding") !== bindingId(before, "endBinding")) return `${before.id} changed its bindings`;
    if (!same(element.groupIds, before.groupIds)) return `${before.id} changed its groups`;
  }
  return restored.length === converted.length ? undefined : "restore added elements";
}

function bindingId(element: OrderedExcalidrawElement, end: "startBinding" | "endBinding"): string | undefined {
  return element.type === "arrow" || element.type === "line" ? element[end]?.elementId : undefined;
}

/**
 * Build the published pair for one transferred page: the scene after official
 * conversion and `restore`, and its PNG and optional SVG from that restored scene.
 * Refuses with `TRANSFER_RESTORE_CHANGED` when `restore` would move, resize,
 * rebind or regroup a transferred element, so the PNG always shows the saved scene.
 *
 * The PNG has no extra padding: the transferred canvas rectangle already
 * carries PlantUML's own margin, so the image keeps the native PlantUML size.
 */
export async function exportTransferPage({ page, svg }: { page: TransferPage; svg?: boolean }) {
  const converted = await convertTransferScene(page);
  const { restore } = await import("@excalidraw/excalidraw");
  await document.fonts.ready;
  const restored: { elements: OrderedExcalidrawElement[]; files: BinaryFiles } =
    restore(structuredClone(converted), null, null, RESTORE);
  const change = restoreChange(converted.elements, restored.elements);
  if (change)
    throw new DrawSceneError("Official restore changed the transferred scene.", [
      { code: "TRANSFER_RESTORE_CHANGED", path: "/scene", severity: "error", message: `Official restore changed the transferred scene: ${change}.` },
    ]);
  const scene = { ...converted, elements: restored.elements, files: restored.files };
  const { png, pngBytes } = await renderScenePng(scene, 0);
  return {
    scene, png, svg: svg ? await renderSceneSvg(scene, 0) : undefined,
    checks: { rendererVersion: "0.18.1", elements: scene.elements.length, pngBytes },
  };
}

/** The SVG owns the card dimensions. Fit the new glyphs before Excalidraw measures and anchors them. */
type LabelPart = { id: string; type: string; groupIds: string[]; x: number; y: number; width: number; height: number; backgroundColor?: string; customData?: { plantuml?: TransferAddress }; fontFamily?: number; fontSize: number; text: string };
function fitHandwrittenLabels(elements: LabelPart[], anchors: TransferPage['textAnchors']) {
  const cards = new Map<string, LabelPart[]>();
  for (const part of elements) {
    const role = part.customData?.plantuml?.part;
    if ((role !== "shape" && role !== "head") || !part.backgroundColor || part.backgroundColor === "transparent") continue;
    for (const group of part.groupIds) {
      const surfaces = cards.get(group) ?? [];
      surfaces.push(part);
      cards.set(group, surfaces);
    }
  }
  if (!cards.size) return;
  const context = document.createElement("canvas").getContext("2d");
  if (!context) throw new Error("A 2D canvas is required to measure handwritten labels.");
  for (const text of elements) {
    if (text.type !== "text" || text.fontFamily !== 5) continue;
    const anchor = anchors[text.id];
    const x = anchor?.x ?? text.x;
    const y = text.y + text.fontSize / 2;
    const card = text.groupIds.flatMap(group => cards.get(group) ?? [])
      .find(c => x >= c.x && x <= c.x + c.width && y >= c.y && y <= c.y + c.height);
    if (!card) continue;
    const left = x - card.x, right = card.x + card.width - x;
    const width = (anchor?.anchor === "middle" ? 2 * Math.min(left, right) : anchor?.anchor === "end" ? left : right) - 2;
    context.font = text.fontSize + "px Excalifont";
    const measured = Math.max(...text.text.split("\n").map(line => context.measureText(line).width));
    if (width > 0 && measured > width) {
      const size = text.fontSize * width / measured;
      text.y += (text.fontSize - size) / 2;
      text.fontSize = size;
    }
  }
}

/**
 * Finish one transferred PlantUML page in the browser: run Excalidraw's
 * official conversion (text measurement, bindings, bound-element lists),
 * restore the exact arrow points that the converter nudges by 0.5, and put
 * each anchored text back on its SVG anchor after measurement.
 *
 * The caller still runs `restore` and the export, as for every Draw scene.
 */
export async function convertTransferScene(page: TransferPage) {
  if (typeof document === "undefined")
    throw new DrawSceneError("Official Excalidraw conversion requires a browser.", [
      { code: "BROWSER_REQUIRED", path: "/", message: "Use convertPlantumlSvg for the pure skeleton." },
    ]);
  await loadSceneFonts(page.elements);
  const { convertToExcalidrawElements } = await import("@excalidraw/excalidraw");
  // The SVG converter supplies Excalidraw skeleton records; adapt them at the package boundary.
  const skeleton = structuredClone(page.elements) as ExcalidrawElementSkeleton[];
  fitHandwrittenLabels(skeleton as LabelPart[], page.textAnchors);
  const converted = normalizeConvertedElements<OrderedExcalidrawElement>(
    convertToExcalidrawElements(skeleton, { regenerateIds: false }),
    skeleton,
  );
  const elements = converted.map((element) => {
    const anchor = page.textAnchors[element.id];
    if (!anchor || element.type !== "text") return element;
    const shift = anchor.anchor === "middle" ? element.width / 2 : element.width;
    return { ...element, x: anchor.x - shift };
  });
  return {
    type: "excalidraw",
    version: 2,
    source: "locus-draw",
    elements,
    appState: {
      exportEmbedScene: false,
      exportBackground: true,
      viewBackgroundColor: page.appState.viewBackgroundColor,
      exportWithDarkMode: false,
    },
    files: structuredClone(page.files) as BinaryFiles,
  };
}
