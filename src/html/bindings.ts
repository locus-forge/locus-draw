import { semanticBlocksFor } from "../authoring/bounds.js";
import type { ElementLike, PlacedBlock } from "../authoring/bounds.js";
import type { FlowDiagramResult } from "../authoring/diagram.js";
import { getBlockSemanticMeta, getElementMeta } from "../authoring/htmlMeta.js";
import { treeRowGuides, type IndentedTreeResult } from "../authoring/primitives.js";
import type { Scene } from "../authoring/scene.js";
import type { DiagramBuildMetadata } from "../authoring/templates/c4.js";
import type { SourceDiagnostic } from "../source/types.js";
import type { NormalizedElement } from "./normalize.js";
import { escapeHtml, renderSafeCommonMark } from "./sanitize.js";
import type { HtmlArtifactPage, RenderHtmlOptions, SceneBinding, SemanticTarget } from "./types.js";

const elementIds = (elements: readonly ElementLike[]) => elements.map((element) => String(element.id));
const objectKey = (target: SemanticTarget) => `${target.kind}:${target.id}`;

export function bindingsFromFlow(result: FlowDiagramResult): SceneBinding[] {
  const nodes: SceneBinding[] = Object.values({ ...result.nodes, ...result.notes }).map((node) => ({
    target: { kind: "node", id: node.id },
    title: getElementMeta(node.frame)?.title ?? (typeof node.texts[0]?.text === "string" ? node.texts[0].text : node.id),
    elementIds: elementIds(node.block.elements),
    anchorId: String(node.frame.id),
    role: getElementMeta(node.frame)?.role,
  }));
  let labelIndex = 0;
  const edges = result.edges.map((edge, index): SceneBinding => {
    const arrow = result.edgeArrows[index];
    const label = edge.label ? result.edgeLabels[labelIndex++] : undefined;
    return {
      target: { kind: "edge", id: edge.id },
      title: typeof label?.text === "string" ? label.text : `${edge.from ?? edge.id} → ${edge.to ?? edge.id}`,
      elementIds: elementIds(label ? [arrow, label] : [arrow]),
      anchorId: String(arrow.id),
      role: getElementMeta(arrow)?.role,
      endpoints: edge.from !== undefined && edge.to !== undefined ? { from: edge.from, to: edge.to } : undefined,
    };
  });
  return [...nodes, ...edges];
}

export function bindingsFromC4(input: DiagramBuildMetadata | { metadata: DiagramBuildMetadata }): SceneBinding[] {
  const { system, containers, relationships } = "metadata" in input ? input.metadata : input;
  return [
    { target: { kind: "area", id: system.id }, title: system.name, elementIds: system.elementIds },
    ...containers.map((container): SceneBinding => ({
      target: { kind: "node", id: container.id },
      title: container.name,
      elementIds: container.elementIds,
      anchorId: container.elementIds[0],
      role: container.status,
    })),
    ...relationships.map((relationship): SceneBinding => ({
      target: { kind: "edge", id: relationship.id },
      title: relationship.description,
      elementIds: relationship.elementIds,
      anchorId: relationship.elementIds[0],
      role: relationship.status,
      endpoints: { from: relationship.from, to: relationship.to },
    })),
  ];
}

const AMBIGUOUS_TARGET_PREFIX = /^(?:node|edge|area):/;

export function bindingsFromTree(result: IndentedTreeResult): SceneBinding[] {
  const parents: string[] = [];
  return result.rowList.map((row) => {
    const anchor = row.anchorBlock.bindingTarget ?? row.block.elements.find((element) => element.type === "text");
    const parent = parents[row.depth - 1];
    const binding: SceneBinding = {
      target: { kind: "node", id: row.id },
      title: row.name,
      elementIds: elementIds([...row.block.elements, ...treeRowGuides(row)]),
      anchorId: anchor && String(anchor.id),
      parentId: parent !== undefined && AMBIGUOUS_TARGET_PREFIX.test(parent) ? `node:${parent}` : parent,
    };
    parents[row.depth] = row.id;
    return binding;
  });
}

interface CandidateBinding {
  binding: SceneBinding;
  hasExplicitTitle: boolean;
}

function blockBindings(scene: Scene): CandidateBinding[] {
  const blocks = new Set<PlacedBlock>();
  for (const element of scene.elements) {
    for (const block of semanticBlocksFor(element)) blocks.add(block);
  }

  return [...blocks].flatMap((block) => {
    const meta = getBlockSemanticMeta(block);
    if (!meta) return [];
    const hasExplicitTitle = typeof meta.title === "string" && meta.title.trim().length > 0;
    return [{
      hasExplicitTitle,
      binding: {
        target: { kind: meta.kind, id: meta.id },
        title: hasExplicitTitle ? meta.title! : meta.id,
        elementIds: elementIds(block.elements),
        anchorId: block.bindingTarget && String(block.bindingTarget.id),
        role: meta.role,
        parentId: meta.parentId,
        breadcrumb: meta.breadcrumb,
        kindLabel: meta.kindLabel,
        statusLabel: meta.statusLabel,
      },
    }];
  });
}

export interface ResolvedBindings extends Pick<HtmlArtifactPage, "objects" | "roles" | "adjacency" | "branches"> {
  bindings: Map<string, SceneBinding>;
  byElement: Map<string, string>;
  parents: Map<string, string>;
  edgeEndpoints: Record<string, string[]>;
}

export function resolveBindings(
  scene: Scene,
  elements: readonly NormalizedElement[],
  options: RenderHtmlOptions,
  diagnostics: SourceDiagnostic[],
): ResolvedBindings {
  const allElements = new Map(elements.map((element) => [element.id, element]));
  const bindings = new Map<string, SceneBinding>();
  const report = (code: string, path: string, message: string) => diagnostics.push({ code, path, message, severity: "warning" });
  const autoScene: CandidateBinding[] = options.autoBindings !== false
    ? scene.getBindings().map((binding) => ({ binding, hasExplicitTitle: true }))
    : [];
  const autoBlocks: CandidateBinding[] = options.autoBindings !== false ? blockBindings(scene) : [];
  const explicitBindings: CandidateBinding[] = (options.bindings ?? []).map((binding) => ({
    binding,
    hasExplicitTitle: true,
  }));
  const passes: Array<{ pathPrefix: string; isAutomatic: boolean; candidates: readonly CandidateBinding[] }> = [
    { pathPrefix: "$.autoBindings", isAutomatic: true, candidates: autoScene },
    { pathPrefix: "$.blockBindings", isAutomatic: true, candidates: autoBlocks },
    { pathPrefix: "$.bindings", isAutomatic: false, candidates: explicitBindings },
  ];
  for (const { pathPrefix, isAutomatic, candidates } of passes) {
    const seen = new Set<string>();
    for (const [index, { binding, hasExplicitTitle }] of candidates.entries()) {
      const key = objectKey(binding.target);
      const path = `${pathPrefix}[${index}]`;
      const uniqueIds = new Set(binding.elementIds);
      if (seen.has(key) || uniqueIds.size !== binding.elementIds.length) {
        report("HTML_DUPLICATE_BINDING", path, `Duplicate binding or element ID for '${key}'.`);
        continue;
      }
      if (uniqueIds.size === 0 || binding.elementIds.some((id) => !allElements.has(id))
        || (binding.anchorId !== undefined && !uniqueIds.has(binding.anchorId))) {
        report("HTML_STALE_BINDING", path, `Binding '${key}' refers to missing elements or an invalid anchor.`);
        continue;
      }
      seen.add(key);
      const prior = bindings.get(key);
      const sameObject = prior && binding.elementIds.some((id) => prior.elementIds.includes(id));
      if (prior && !sameObject) {
        if (isAutomatic) {
          report("HTML_DUPLICATE_BINDING", path, `Conflicting automatic bindings for '${key}'.`);
          continue;
        }
        report("HTML_DUPLICATE_BINDING", path, `Binding '${key}' replaces a different object.`);
      }
      // A supplied or block semantic binding can enrich an automatic binding for the same object.
      if (sameObject) {
        bindings.set(key, {
          ...binding,
          title: hasExplicitTitle ? binding.title : (prior.title || binding.title),
          elementIds: [...new Set([...prior.elementIds, ...binding.elementIds])],
          anchorId: binding.anchorId ?? prior.anchorId,
          role: binding.role ?? prior.role,
          parentId: binding.parentId ?? prior.parentId,
          endpoints: binding.endpoints ?? prior.endpoints,
          breadcrumb: binding.breadcrumb ?? prior.breadcrumb,
          kindLabel: binding.kindLabel ?? prior.kindLabel,
          statusLabel: binding.statusLabel ?? prior.statusLabel,
        });
      } else {
        bindings.set(key, binding);
      }
    }
  }

  const details = new Map<string, NonNullable<RenderHtmlOptions["details"]>[number]>();
  for (const [index, detail] of (options.details ?? []).entries()) {
    const key = objectKey(detail.target);
    if (!bindings.has(key)) report("HTML_STALE_DETAILS", `$.details[${index}]`, `No object matches '${key}'.`);
    else if (details.has(key)) report("HTML_DUPLICATE_DETAILS", `$.details[${index}]`, `Duplicate details for '${key}'.`);
    else details.set(key, detail);
  }

  const objects: HtmlArtifactPage["objects"] = {};
  const branches: HtmlArtifactPage["branches"] = {};
  const byElement = new Map<string, string>();
  const anchors = new Map<string, string>();
  const parents = new Map<string, string>();
  const edgeEndpoints: Record<string, string[]> = {};
  const roles = new Set<NonNullable<SceneBinding["role"]>>();
  const neighbors = new Map<string, Set<string>>([...bindings.keys()].map((key) => [key, new Set()]));

  function link(a: string, b?: string) {
    if (b === undefined || a === b) return;
    neighbors.get(a)?.add(b);
    neighbors.get(b)?.add(a);
  }

  for (const [key, binding] of bindings) {
    const { target, title, role, anchorId } = binding;
    const detail = details.get(key);
    const rawBreadcrumb = detail?.breadcrumb ?? binding.breadcrumb;
    const breadcrumb = Array.isArray(rawBreadcrumb)
      ? rawBreadcrumb.map((item) => String(item).trim()).filter((item) => item.length > 0)
      : undefined;
    const rawKindLabel = detail?.kindLabel ?? binding.kindLabel;
    const kindLabel = typeof rawKindLabel === "string" && rawKindLabel.trim().length > 0
      ? rawKindLabel.trim()
      : undefined;
    const rawStatusLabel = detail?.statusLabel ?? binding.statusLabel;
    const statusLabel = typeof rawStatusLabel === "string" && rawStatusLabel.trim().length > 0
      ? rawStatusLabel.trim()
      : undefined;
    objects[key] = {
      id: target.id,
      kind: target.kind,
      title,
      role,
      summary: detail?.summary,
      details: detail?.details,
      detailsFormat: detail?.detailsFormat,
      detailsHtml: detail?.details === undefined ? undefined : detail.detailsFormat === "commonmark-v1"
        ? renderSafeCommonMark(detail.details)
        : `<p>${escapeHtml(detail.details)}</p>`,
      sources: detail?.sources && [...detail.sources],
      ...(breadcrumb && breadcrumb.length > 0 ? { breadcrumb } : {}),
      ...(kindLabel !== undefined ? { kindLabel } : {}),
      ...(statusLabel !== undefined ? { statusLabel } : {}),
    };
    if (role) roles.add(role);
    if (anchorId) anchors.set(anchorId, key);
    for (const id of binding.elementIds) {
      const other = byElement.get(id);
      if (other) {
        link(key, other);
        if (binding.target.kind !== "area" && bindings.get(other)?.target.kind !== "area") {
          report("HTML_OVERLAPPING_BINDING", "$.bindings", `Element '${id}' belongs to both '${other}' and '${key}'.`);
        }
      }
      if (!other || bindings.get(other)?.target.kind === "area") byElement.set(id, key);
    }
  }

  function resolveObject(id: string) {
    return anchors.get(id) ?? byElement.get(id) ?? (bindings.has(id) ? id : undefined)
      ?? (bindings.has(`node:${id}`) ? `node:${id}` : undefined)
      ?? (bindings.has(`area:${id}`) ? `area:${id}` : undefined);
  }

  for (const [key, binding] of bindings) {
    if (binding.parentId !== undefined) {
      const parent = resolveObject(binding.parentId);
      if (parent) parents.set(key, parent);
      else report("HTML_STALE_BINDING_PARENT", "$.bindings", `Parent '${binding.parentId}' of '${key}' was not found.`);
    }
    const endpoints = binding.endpoints;
    const resolvedEndpoints = new Set<string>();
    if (endpoints) {
      const from = resolveObject(endpoints.from);
      const to = resolveObject(endpoints.to);
      if (!from || !to) report("HTML_STALE_BINDING_ENDPOINT", "$.bindings", `Missing endpoint for '${key}'.`);
      else {
        resolvedEndpoints.add(from);
        resolvedEndpoints.add(to);
      }
      link(key, from);
      link(key, to);
      if (from) link(from, to);
    }
    for (const id of binding.elementIds) {
      const element = allElements.get(id);
      if (element?.type === "line" || element?.type === "arrow") {
        for (const linked of element.linkedElements) {
          const resolved = resolveObject(linked);
          link(key, resolved);
          if (binding.target.kind === "edge" && resolved && resolved !== key) {
            resolvedEndpoints.add(resolved);
          }
        }
      }
    }
    if (resolvedEndpoints.size > 0) {
      edgeEndpoints[key] = [...resolvedEndpoints];
    }
  }

  const cyclic = new Set<string>();
  for (const key of parents.keys()) {
    const visited = new Set([key]);
    let parent = parents.get(key);
    while (parent && !visited.has(parent)) {
      visited.add(parent);
      parent = parents.get(parent);
    }
    if (parent) {
      report("HTML_CYCLIC_BINDING_PARENT", "$.bindings", `Cyclic parent relationship for '${key}'.`);
      cyclic.add(key);
    } else {
      visited.delete(key);
      for (const ancestor of visited) (branches[ancestor] ??= []).push(key);
    }
  }
  for (const key of cyclic) parents.delete(key);

  const adjacency = Object.fromEntries([...neighbors].map(([key, set]) => [key, [...set]]));
  return { bindings, byElement, parents, edgeEndpoints, objects, roles: [...roles], adjacency, branches };
}
