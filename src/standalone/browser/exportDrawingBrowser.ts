import { loadSceneFonts } from "../../scene/browser.js";
import { renderScenePng } from "./renderScenePng.js";
import { renderSceneSvg } from "./renderSceneSvg.js";
import { DrawSceneError } from "../../presentation/errors.js";

import type { ExcalidrawArrowElement, ExcalidrawLinearElement, ExcalidrawElement, ExcalidrawTextElement, OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";
import type { BinaryFiles } from "@excalidraw/excalidraw/types";
import type { ExcalidrawSceneObject } from "../../authoring/scene.js";

const { convertToExcalidrawElements, exportToCanvas, restore, restoreElements } = await import("@excalidraw/excalidraw");

const ends = ["startBinding", "endBinding"] as const;
function bindingError(arrow: ExcalidrawLinearElement, field: (typeof ends)[number]): never {
  const message = `Arrow ${arrow.id} could not preserve ${field} to ${arrow[field]!.elementId}.`;
  throw new DrawSceneError(message, [{ code: "JS_BINDING_LOST", path: `/elements/${arrow.id}/${field}`, message }]);
}

function editorBindings(elements: ExcalidrawElement[]) {
  const bound = elements.filter((el): el is ExcalidrawArrowElement => el.type === "arrow" && !!(el.startBinding || el.endBinding));
  if (!bound.length) return;
  const targetIds = new Set(bound.flatMap(el => [el.startBinding?.elementId, el.endBinding?.elementId]));
  const skeleton = [
    // The skeleton converter omits images. Use their rectangular geometry only
    // to compute binding metadata. Restore still sees the original image and ID.
    ...elements.filter(el => targetIds.has(el.id)).map(el =>
      el.type === "image" ? { ...el, type: "rectangle" } : el),
    // Restore uses the first vertex as the arrow origin. Scene uses its bounding box.
    ...(restoreElements(bound, null) as ExcalidrawLinearElement[]).map(el => ({
      ...el,
      start: el.startBinding && { id: el.startBinding.elementId },
      end: el.endBinding && { id: el.endBinding.elementId },
    })),
  ];
  // Only take the native binding metadata. The skeleton converter also changes
  // arrow vertices, seeds and stroke properties that already belong to Scene.
  const native = new Map((convertToExcalidrawElements(skeleton as ExcalidrawElementSkeleton[], { regenerateIds: false }) as OrderedExcalidrawElement[]).map(el => [el.id, el]));
  for (const arrow of bound) {
    for (const field of ends) {
      if (!arrow[field]) continue;
      const converted = native.get(arrow.id);
      const binding = converted?.type === "arrow" ? converted[field] : undefined;
      if (binding?.elementId !== arrow[field]!.elementId) bindingError(arrow, field);
      Object.assign(arrow, { [field]: binding });
    }
  }
}

export async function exportDrawingScene({ scene, svg }: { scene: ExcalidrawSceneObject; svg?: boolean }) {
  const elements = scene.elements as unknown as ExcalidrawElement[];
  editorBindings(elements);
  const text = elements.filter((el): el is ExcalidrawTextElement => el.type === "text" && !el.isDeleted);
  if (text.length) {
    await loadSceneFonts(text);
    // The official canvas exporter loads the glyph subsets used by these labels.
    // Measure only after they are ready, including on a cold browser launch.
    await exportToCanvas({ elements: text, files: {}, maxWidthOrHeight: 1 });
  }
  const restored: { elements: OrderedExcalidrawElement[]; files: BinaryFiles } = restore({ ...scene, elements, files: scene.files as BinaryFiles }, null, null, { repairBindings: true, refreshDimensions: true });
  const after = new Map(restored.elements.map(el => [el.id, el]));
  const allocated = text.filter(el => el.autoResize === false && !el.containerId);
  const natural = new Map((restoreElements(allocated.map(el => ({ ...el, autoResize: true })), null,
    { repairBindings: true, refreshDimensions: true }) as OrderedExcalidrawElement[]).map(el => [el.id, el.width]));
  const diagnostics = [];
  for (const [index, el] of elements.entries()) {
    const actual = restored.elements[index];
    if (actual?.id !== el.id || actual?.type !== el.type) {
      const message = `Official restore changed or dropped ${el.type} "${el.id}" at index ${index}. Use unique element IDs and nonempty geometry.`;
      throw new DrawSceneError(message, [{ code: "JS_RESTORE_CHANGED", path: `/elements/${index}`, message }]);
    }
    const measured = natural.get(el.id);
    if (el.type === "text" && measured !== undefined && measured > el.width) {
      diagnostics.push({
        severity: "warning", code: "TEXT_WIDTH_OVERFLOW", path: `/elements/${index}/width`, elementId: el.id,
        message: `Text "${el.text.slice(0, 80)}" at (${el.x}, ${el.y}) needs ${Math.ceil(measured)} px; allocated ${el.width} px. Widen the label or insert a line break.`,
      });
    }
    for (const field of ends) {
      if (el.type !== "arrow") continue;
      const id = el[field]?.elementId;
      if (id && (actual.type !== "arrow" || actual[field]?.elementId !== id || !after.get(id)?.boundElements?.some(ref => ref.id === el.id && ref.type === "arrow")))
        bindingError(el, field);
    }
  }
  const result = { ...scene, elements: restored.elements, files: restored.files };
  const { png, pngBytes } = await renderScenePng(result, 24);
  return {
    scene: result, png, svg: svg ? await renderSceneSvg(result, 24) : undefined, diagnostics,
    checks: { officialRestore: true, rendererVersion: "0.18.1", elements: result.elements.length, pngBytes },
  };
}
