import { buildSceneSkeleton } from "../presentation/skeleton.js";
import { handwrittenElement } from "./handwritten.js";
export { handwrittenElement, hasHandwrittenText, matchesPresentationFont, hatchedNodeIds } from "./handwritten.js";
import { protectedSceneParts } from "../presentation/page.js";
import { createWorkBudget, LayoutResourceError, assertSceneGeometry } from "../limits.js";
import { DrawSceneError, relationSearchBudgetRepair } from "../presentation/errors.js";
import { relationLabelText } from "../presentation/relationLabels.js";
import { drawingModel } from "./input.js";
import { splitElements } from "./snapshot.js";
import type { BuildOptions, DrawSceneBuild, DrawSceneInput } from "./types.js";
export { DrawSceneError, LayoutEngineError } from "../presentation/errors.js";
export {
  semanticElementId,
  stableSeed,
  compareIds,
} from "../presentation/identity.js";
export { needsLayoutEngines } from "../presentation/layout.js";
/** One pure builder for standalone Draw and document consumers. */
export function buildScene(input: DrawSceneInput, { runtime, style }: BuildOptions = {}): DrawSceneBuild {
  const budget = createWorkBudget();
  let validatedModel: ReturnType<typeof drawingModel> | undefined;
  try {
  const model = validatedModel = drawingModel(input, {budget});
  model.handwritten = style === "handwritten";
  const build = buildSceneSkeleton(model, runtime, {budget});
  if (style === 'handwritten') {
    // Preserve the prescribed ArchiMate paint. Page legends use the same card treatment.
    build.elements = build.elements.map(element => handwrittenElement(element,
      model.presentationProfile !== 'archimate-application-v1' && element.part?.kind === 'node'
      && ['shape', 'card-outline', 'card-cap'].includes(element.part.role)));
  }
  assertSceneGeometry(build.elements, "/scene", budget);
  const { elements, geometry } = splitElements(
    build.elements,
    protectedSceneParts(model),
  );
  return {
    ...build,
    elements,
    parts: geometry.parts,
    geometry,
    profile: input.profile,
    id: input.id,
  };
  } catch (error) {
    if (error instanceof LayoutResourceError) {
      const model = validatedModel;
      const diagnostics = error.diagnostics.map(diagnostic => {
        const match = /^\/layout\/labels(?:\/([^/]+))?$/.exec(diagnostic.path);
        // Other refusals on this path (derived geometry, list limits) are not search exhaustion.
        if (!match || !diagnostic.message.startsWith("The operation exhausted its ")) return diagnostic;
        if (!model) return diagnostic;
        const visibleLabels = model.edges.filter(edge => relationLabelText(model, edge));
        const labelSummary = `The diagram has ${visibleLabels.length} visible relation labels across ${model.edges.length} relations.`;
        const edgeId = match[1]?.replace(/~1/g, '/').replace(/~0/g, '~');
        const repair = relationSearchBudgetRepair(model, visibleLabels, edgeId);
        return {...diagnostic, message: `${diagnostic.message} ${labelSummary} ${repair}`};
      });
      throw Object.assign(new DrawSceneError(diagnostics[0].message, diagnostics), {code: error.code});
    }
    throw error;
  }
}
export * as presentation from "../presentation/primitives.js";
export { hydrateSnapshot, splitElements } from "./snapshot.js";
export {
  normalizeConvertedElements,
  selectOfficialSceneElements,
} from "../presentation/conversion.js";

// Used by the two actual browser PNG consumers; no browser dependency here.
export { rasterDimensions, RasterLimitError } from "../limits.js";
