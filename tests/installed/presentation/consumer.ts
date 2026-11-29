import { toDrawing, type DiagramSource } from "@locus-forge/locus-draw/source";
import {
  buildScene,
  needsLayoutEngines,
  presentation,
  type DrawSceneInput,
  type DrawSceneBuild,
  type PresentationSnapshot,
  type DrawGuideRole,
  type DrawGuideRelation,
} from "@locus-forge/locus-draw/scene";
import {
  inspectPresentation,
  pageGeometry,
  reconcilePresentation,
  type GeometryPatch,
} from "@locus-forge/locus-draw/geometry";
declare const source: DiagramSource;
const input: DrawSceneInput = toDrawing(source);
const selectedTemplate = presentation.cardTemplate({ template: presentation.currentCardTemplate() });
presentation.contextualCardTemplate(input, selectedTemplate);
presentation.resolveGridLayout(input, new Map([["api", { width: 200, height: 100 }]]));
const layout = presentation.layoutModel(input);
pageGeometry.createPageLayer(input, layout);
if ("messageTop" in layout) {
  const sequenceSpacing: [number, number] = [layout.messageTop, layout.messageGap];
  void sequenceSpacing;
}
needsLayoutEngines({ nodes: [], edges: [] });
const box = new Map([["a", { x: 0, y: 0, width: 200, height: 100 }]]);
pageGeometry.createPageLayer({ id: "plan", layout: { areas: [{ id: "group", title: "Group", nodeIds: ["a"] }] } }, { boxes: box });
presentation.resolveGridLayout({ edges: [], layout: { grid: { cells: { a: [0, 0] } } } }, box);
needsLayoutEngines({
  nodes: [{ id: "a" }], edges: [{ id: "edge" }],
  layout: { positions: { a: { x: 0, y: 0 } }, presentation: { relations: { edge: { shape: "straight" } } } },
});
needsLayoutEngines({
  nodes: [], edges: [{ id: "edge" }],
  layout: { presentation: { routing: "straight", relations: { edge: { display: false } } } },
});
const hintSources: number[][] = presentation.compileLayoutHints(input).alignments.map(item => item.sourceIndices);
void hintSources;
const build: DrawSceneBuild = buildScene(input);
const current: PresentationSnapshot = {
  elements: build.elements,
  geometry: build.geometry,
};
const inspected = inspectPresentation(input, current);
const patches: GeometryPatch[] = reconcilePresentation(
  input,
  current,
  current,
).patches;
const width: number | undefined = build.layout.boxes.get("sender")?.width;
void [inspected, patches, width];

const role: DrawGuideRole = {
  id: "service",
  label: "Service",
  shape: "rectangle",
  glyph: null,
  fill: "#fff",
  stroke: "#000",
  ink: "#000",
  panel: "#fff",
};
const relation: DrawGuideRelation = {
  id: "flow",
  label: "Flow",
  stroke: "#000",
  arrowhead: "arrow",
};
// @ts-expect-error Document evidence is not a guide role field.
const invalidRole: DrawGuideRole = { ...role, evidence: [] };
// @ts-expect-error A relation sample is a closed visual record.
const invalidRelation: DrawGuideRelation = { ...relation, customData: {} };
void [role, relation, invalidRole, invalidRelation];

// Runtime and declarations agree on renderer selectors and required content.
// @ts-expect-error Missing required node kind is not a prepared visual node.
const missingKind: DrawSceneInput["nodes"][number] = { id: "a", label: "A", status: "current", technical: {} };
// @ts-expect-error Node status is closed.
const retired: DrawSceneInput["nodes"][number] = { id: "a", label: "A", kind: "caller-kind", status: "retired", technical: {} };
// @ts-expect-error Page notes is required even when empty.
const missingNotes: DrawSceneInput["page"] = { title: "Page", question: "Why?" };
// @ts-expect-error The guide only admits native shape samples.
const unknownShape: DrawGuideRole = { ...role, shape: "image" };
// @ts-expect-error Arbitrary glyph names are not silently discarded.
const unknownGlyph: DrawGuideRole = { ...role, glyph: "mystery" };
// @ts-expect-error Arrowheads use the complete pinned primitive contract.
const unknownArrow: DrawGuideRelation = { ...relation, arrowhead: "mystery" };
// @ts-expect-error Port sides are geometric sides, not label sides.
const badRoute: NonNullable<DrawSceneInput["layout"]["routes"]>[string] = { sourceSide: "above", targetSide: "left" };
const crowfoot: DrawGuideRelation = { ...relation, arrowhead: "crowfoot_one_or_many", strokeStyle: "dotted" };
const body: DrawGuideRole = { ...role, body: "cylinder", glyph: "application-process", roundness: { type: 1 } };
void [missingKind, retired, missingNotes, unknownShape, unknownGlyph, unknownArrow, badRoute, crowfoot, body];
