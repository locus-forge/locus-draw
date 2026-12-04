import { hasHandwrittenText } from '../scene/handwritten.js';
import type { Box } from '../graph-layout/types.js';
import { semanticElementId } from "../presentation/identity.js";
import { activeNodeAppearance, modelCardTemplate } from "../presentation/cards/template.js";
import { nodeSize } from "../presentation/layout.js";
import { nodeTextTiers, nodeGroupId } from "../presentation/presentation.js";
import {
  nativeCardBody,
  nativeCardDecorations,
  nativeCardGlyphs,
  nativeShape,
} from "../presentation/nativePresentation.js";
import { protectedSceneParts } from "../presentation/page.js";
import { edgeGroupId } from "../presentation/relationLabels.js";
import { isDiagramPresentationProfile } from "../presentation/profiles.js";
import type { DrawingModel, LabelAnchor, PresentationSnapshot, SceneElement, ScenePart } from "../scene/types.js";

type DescribedPart = ScenePart & { expectedType: string; slot?: Box; points?: number[][]; fileId?: string; badge?: string; fontSize?: number; fontFamily?: number };
export type GeometryReporter = (code: string, element: Pick<SceneElement, "id"> | null | undefined, message: string) => void;

/** Describe canonical parts without invoking placement, routing or a runtime. */
export function describeParts(model: DrawingModel, frames?: ReadonlyMap<string, SceneElement>): DescribedPart[] {
  const template = modelCardTemplate(model),
    family = model.layout.family,
    options = { template };
  const parts: DescribedPart[] = [];
  const add = (kind: ScenePart["kind"], subjectId: string, role: string, extra: Omit<DescribedPart, "kind" | "subjectId" | "role" | "elementId">) =>
    parts.push({
      elementId: semanticElementId(kind, subjectId, role),
      kind,
      subjectId,
      role,
      ...extra,
    });
  for (const node of model.nodes) {
    const size = nodeSize(node, family, false, template),
      box = { x: 0, y: 0, ...size };
    const container =
      family === "component" &&
      model.edges.some(
        (edge) => edge.kind === "contains" && edge.from === node.id,
      );
    const groupId = nodeGroupId(node);
    const authored = template.nodeAppearance && Object.hasOwn(template.nodeAppearance, node.id);
    add("node", node.id, "shape", {
      groupId,
      expectedType: nativeShape(node, options),
      ...(authored && !container && {slot:box}),
      ...(template.id === undefined ? {} : { presentation: template.id }),
    });
    const frame = authored && container ? frames?.get(semanticElementId('node', node.id, 'shape')) : undefined;
    // Expanded component boundaries own the silhouette. Text, badges and icons
    // still occupy the intrinsic header width used to place the children.
    const bodyBox = frame && typeof frame.width === 'number' && typeof frame.height === 'number'
      ? {...box, width:frame.width, height:frame.height} : box;
    const anatomy = nodeTextTiers(
      node,
      {},
      family === "sequence" ? size.width : undefined,
      options,
    );
    for (const part of [
      ...nativeCardBody(node, bodyBox, options),
      ...nativeCardDecorations(node, box, options),
      ...nativeCardGlyphs(
        node,
        container ? { ...box, width: anatomy.width } : box,
        container,
        options,
      ),
      ...anatomy.tiers,
    ]) {
      const protectedRole = authored && ['icon-image','badge-shape','badge','card-cap','card-outline','card-fold'].includes(part.role);
      const slot = !protectedRole ? undefined : 'x' in part ? {x:part.x, y:part.y, width:part.width, height:part.height}
        : {x:part.inset, y:part.y!, width:part.width, height:part.height};
      add("node", node.id, part.role, {
        ...(slot && {slot}),
        ...(slot && 'points' in part && Array.isArray(part.points) ? {points:part.points} : {}),
        ...('fileId' in part && {fileId:part.fileId}),
        ...(part.role === 'badge' && 'text' in part && {badge:part.text, fontSize:part.fontSize, fontFamily:template.handwritten ? 5 : part.fontFamily ?? 2}),
        groupId,
        expectedType: "type" in part ? part.type ?? "text" : "text",
      });
    }
    if (family === "sequence")
      add("node", node.id, "lifeline", { groupId, expectedType: "rectangle" });
  }
  const diagram = isDiagramPresentationProfile(model.presentationProfile);
  for (const edge of model.edges) {
    const group = diagram ? { groupId: edgeGroupId(edge) } : {};
    add("edge", edge.id, "arrow", { ...group, expectedType: "arrow" });
    if (diagram && edge.displayText)
      add("edge", edge.id, "label-mask", {
        ...group,
        expectedType: "rectangle",
      });
    if (!diagram || edge.displayText)
      add("edge", edge.id, "label", { ...group, expectedType: "text" });
  }
  const protectedParts = protectedSceneParts(model),
    anchors = new Map<string, string>();
  for (const [id, part] of protectedParts)
    if (part.mapped && ["title", "area-shape"].includes(part.role))
      anchors.set(part.groupId, id);
  for (const [id, part] of protectedParts)
    if (part.mapped)
      parts.push({
        elementId: id,
        kind: "page",
        subjectId: part.subjectId,
        role: part.role,
        expectedType: part.type,
        groupId: part.groupId,
        protectedAnchorId: anchors.get(part.groupId),
      });
  return parts;
}

function finiteBox(box: unknown): boolean {
  if (!box || typeof box !== "object" || Array.isArray(box)
    || Object.keys(box).sort().join(",") !== "dx,dy,height,width") return false;
  const fields = box as Record<string, unknown>;
  return ["dx", "dy", "width", "height"].every(key => Number.isFinite(fields[key]));
}
export function validLabelAnchor(anchor: unknown): anchor is LabelAnchor {
  if (!anchor) return false;
  const { at, side } = anchor as Partial<Record<keyof LabelAnchor, unknown>>;
  if (typeof at !== "number" || !Number.isFinite(at) || at < 0.1 || at > 0.9
    || typeof side !== "string" || !["above", "below", "left", "right"].includes(side)) return false;
  const { gap } = anchor as Partial<Record<keyof LabelAnchor, unknown>>;
  return typeof gap === "number" && Number.isFinite(gap) && gap >= 8 && gap <= 24;
}
export function inspectCatalog(model: DrawingModel, snapshot: PresentationSnapshot, report: GeometryReporter) {
  const geometry = snapshot?.geometry;
  if (
    !Array.isArray(snapshot?.elements) ||
    !geometry ||
    !Array.isArray(geometry.parts) ||
    !geometry.labelAnchors ||
    !geometry.groupGeometry
  ) {
    report(
      "INVALID_PRESENTATION_SNAPSHOT",
      null,
      "A snapshot requires elements and the complete geometry catalog.",
    );
    return;
  }
  let measuredModel = model;
  let frames: Map<string, SceneElement> | undefined;
  if (activeNodeAppearance(model.layout.presentation?.nodeAppearance)) {
    const mappedIds = new Set(geometry.parts.map(part => part?.elementId));
    const mapped = snapshot.elements.filter(element => element && mappedIds.has(element.id));
    measuredModel = {...model, handwritten: hasHandwrittenText(mapped)};
    if (model.layout.family === 'component') frames = new Map(mapped.map(element => [element.id, element]));
  }
  const expected = new Map(describeParts(measuredModel, frames).map(part => [part.elementId, part]));
  const seen = new Set<string>();
  for (const part of geometry.parts as readonly ScenePart[]) {
    if (
      !part ||
      typeof part !== "object" ||
      typeof part.elementId !== "string"
    ) {
      report(
        "PRESENTATION_PART_CHANGED",
        null,
        "A presentation catalog needs explicit element identities.",
      );
      continue;
    }
    const wanted = expected.get(part.elementId);
    if (
      !wanted ||
      seen.has(part.elementId) ||
      ([
        "kind",
        "subjectId",
        "role",
        "presentation",
        "groupId",
        "protectedAnchorId",
      ] as const).some((key) => part[key] !== wanted[key])
    )
      report(
        "PRESENTATION_PART_CHANGED",
        { id: part.elementId },
        "A presentation part must retain its canonical identity, role, group and anchor.",
      );
    seen.add(part.elementId);
  }
  const elementsById = new Map<string, SceneElement>();
  for (const element of snapshot.elements as readonly SceneElement[]) {
    if (!element || typeof element.id !== "string") {
      report(
        "INVALID_PRESENTATION_SNAPSHOT",
        null,
        "Every presentation element needs an identity.",
      );
      continue;
    }
    if (element.groupIds != null && !Array.isArray(element.groupIds))
      report(
        "INVALID_PRESENTATION_GROUPS",
        element,
        "Presentation group membership must be an array.",
      );
    if (elementsById.has(element.id))
      report(
        "DUPLICATE_ELEMENT_ID",
        element,
        "Presentation element identities must be unique.",
      );
    elementsById.set(element.id, element);
  }
  const nodes = new Map(model.nodes.map((node) => [node.id, node]));
  const graphGroups = new Map(
    [...expected.values()]
      .filter((part) => part.groupId && ["node", "edge"].includes(part.kind))
      .map((part) => [part.groupId, part]),
  );
  for (const element of snapshot.elements as readonly SceneElement[]) {
    if (!element || element.isDeleted || !Array.isArray(element.groupIds))
      continue;
    const part = expected.get(element.id);
    for (const groupId of element.groupIds as readonly unknown[]) {
      if (typeof groupId !== "string") continue;
      const owner = graphGroups.get(groupId);
      if (
        owner &&
        (part?.kind !== owner.kind || part?.subjectId !== owner.subjectId)
      ) {
        report(
          owner.kind === "node" ? "NODE_GROUP_CHANGED" : "EDGE_GROUP_CHANGED",
          element,
          "A canonical graph group may contain only its own presentation parts.",
        );
      }
    }
  }
  for (const [id, part] of expected) {
    const element = elementsById.get(id);
    if (!element || element.isDeleted)
      report(
        "MISSING_PRESENTATION_PART",
        { id },
        "An expected presentation primitive is missing or deleted.",
      );
    if (element && !element.isDeleted && element.type !== part.expectedType)
      report(
        "PRESENTATION_PART_CHANGED",
        element,
        "A primitive must retain the type selected by its presentation role.",
      );
    if (part.slot && element && !element.isDeleted) {
      const frame = elementsById.get(semanticElementId('node', part.subjectId, 'shape'));
      const expected = part.slot;
      if (!frame || !(Math.abs(element.x-frame.x-expected.x) <= .25 && Math.abs(element.y-frame.y-expected.y) <= .25
        && Math.abs(element.width!-expected.width) <= .25 && Math.abs(element.height!-expected.height) <= .25))
        report('NODE_APPEARANCE_GEOMETRY_CHANGED', element, 'The appearance part must stay in its measured card slot.');
      if (part.points && (!Array.isArray(element.points) || element.points.length !== part.points.length
        || part.points.some(([x,y], i) => {
          const point = element.points![i];
          return !Array.isArray(point) || point.length !== 2 || !(Math.abs(x-point[0]) <= .25 && Math.abs(y-point[1]) <= .25);
        }))) report('NODE_SHAPE_CHANGED', element, 'The card must retain its authored outline and fold.');
      if ((element.angle ?? 0) !== 0 || (element.opacity ?? 100) !== 100)
        report('NODE_APPEARANCE_CHANGED', element, 'The appearance part must stay visible and unrotated.');
      if (part.fileId && (element.fileId !== part.fileId || element.crop != null || (element.angle ?? 0) !== 0
        || !Array.isArray(element.scale) || element.scale.length !== 2 || element.scale.some(scale => scale !== 1)
        || !Array.isArray(element.groupIds) || element.groupIds.length !== 1))
        report('NODE_ICON_CHANGED', element, 'The image must retain its canonical catalog file ID.');
      if (part.badge !== undefined && (element.text !== part.badge || element.originalText !== part.badge
        || element.fontSize !== part.fontSize || element.fontFamily !== part.fontFamily || element.lineHeight !== 1.25))
        report('NODE_BADGE_CHANGED', element, 'The badge must retain its authored text.');
    }
    if (element && !element.isDeleted && ["node", "edge"].includes(part.kind)) {
      const groups = element.groupIds;
      // Bound-label legacy relations have no canonical group. Decision cards
      // retain their historical enclosing-group allowance; other parts are sole-group.
      const valid =
        part.groupId === undefined
          ? groups === undefined ||
            (Array.isArray(groups) && groups.length === 0)
          : Array.isArray(groups) &&
            groups.every((group) => typeof group === "string") &&
            groups.includes(part.groupId) &&
            ((part.kind === "node" &&
              nodes.get(part.subjectId)?.kind === "decision") ||
              (groups.length === 1 && groups[0] === part.groupId));
      if (!valid)
        report(
          part.kind === "node" ? "NODE_GROUP_CHANGED" : "EDGE_GROUP_CHANGED",
          element,
          "The actual primitive must retain its profile's canonical group membership.",
        );
    }
    if (!seen.has(id))
      report(
        "MISSING_PRESENTATION_PART",
        { id },
        "A canonical presentation part is missing.",
      );
    if (part.protectedAnchorId && !finiteBox(geometry.groupGeometry[id]))
      report(
        "PAGE_PART_POSITION_CHANGED",
        { id },
        "Protected group geometry must contain finite relative dimensions.",
      );
  }
  for (const id of Object.keys(geometry.groupGeometry))
    if (!expected.get(id)?.protectedAnchorId)
      report(
        "PAGE_PART_POSITION_CHANGED",
        { id },
        "Group geometry belongs only to an expected protected part.",
      );
  for (const [id, anchor] of Object.entries(geometry.labelAnchors))
    if (expected.get(id)?.role !== "arrow" || !validLabelAnchor(anchor))
      report(
        "EDGE_LABEL_ANCHOR_CHANGED",
        { id },
        "Invalid relation label anchor.",
      );
  const routes = geometry.autoRoutes;
  if (routes !== undefined && (!routes || typeof routes !== 'object' || Array.isArray(routes)))
    report('EDGE_AUTO_ROUTE_CHANGED', null, 'The auto-route catalog must be a record.');
  else for (const [id, points] of Object.entries(routes ?? {})) {
    const part = expected.get(id);
    if (part?.kind !== 'edge' || part.role !== 'arrow' || !Array.isArray(points) || points.length > 254
      || !Array.from(points).every(point => Array.isArray(point) && point.length === 2
        && [0, 1].every(axis => Object.hasOwn(point, axis) && Number.isFinite(point[axis]) && Math.abs(point[axis]) <= 2 ** 25)))
      report('EDGE_AUTO_ROUTE_CHANGED', {id}, 'Auto-route values belong to relation arrows and contain bounded interior points.');
  }
  const diagram = isDiagramPresentationProfile(model.presentationProfile);
  if (diagram)
    for (const edge of model.edges)
      if (
        edge.displayText &&
        !validLabelAnchor(
          geometry.labelAnchors[semanticElementId("edge", edge.id, "arrow")],
        )
      )
        report(
          "EDGE_LABEL_ANCHOR_CHANGED",
          { id: semanticElementId("edge", edge.id, "arrow") },
          "A visible relation requires a saved label anchor.",
        );
}
