import { appearanceFields, isIconId, supportsNodeAppearance, validNodeBadge, validNodeShape } from '../source/nodeAppearance.js';
import { EDITORIAL_TONES, cardSizesForProfile, hasEditorialCardOptions, supportsCardTone, supportsCardWidthControl,
  NODE_WIDTH_MIN, NODE_WIDTH_MAX, FIT_TITLE_MIN_CAP, FIT_TITLE_MAX_CAP } from '../source/profiles.js';
import { RELATION_SHAPES, effectiveRelationShape } from '../source/relationShapes.js';
import { DRAW_RESOURCE_LIMITS as LIMITS, resourceLimit, reserveCompositionWork } from "../limits.js";
import { DrawSceneError } from "../presentation/errors.js";
import { isDiagramPresentationProfile } from "../presentation/profiles.js";
import type { WorkBudget } from "../limits.js";
import type { SourceDiagnostic } from "../source/types.js";
import type { DrawingModel, DrawSceneInput } from "./types.js";

type VisualRecord = Record<string, unknown>;
type VisitValue = (value: unknown, path: string) => void;

const profiles = [
  "legacy", "e2", "c4-2b", "compact-b-structure-v1",
  "compact-b-scenario-candidate-v1", "archimate-application-v1",
  "c4-reference-v1", "editorial-v1", "editorial-v2", "editorial-v3", "editorial-v4", "editorial-v5", "c4-modern-v2", "c4-modern-v1", "task-card-v1",
];
const sides = ["top", "right", "bottom", "left"];
const strokes = ["solid", "dashed", "dotted"];
// Native guide primitives follow the pinned Excalidraw 0.18.1 contracts.
const arrowheads = [null, "arrow", "bar", "dot", "circle", "circle_outline",
  "triangle", "triangle_outline", "diamond", "diamond_outline", "crowfoot_one",
  "crowfoot_many", "crowfoot_one_or_many"];
const glyphs = [null, "person", "software-system", "container", "component",
  "data-store", "artifact", "decision", "application-process",
  "application-component", "data-object"];
const at = (path: string, key: string | number) =>
  `${path}/${String(key).replace(/~/g, "~0").replace(/\//g, "~1")}`;

/** Validate prepared visual records; source/model semantic policy stays with its owner. */
export function drawingModel(input: unknown, { budget }: { budget?: WorkBudget } = {}): DrawingModel & Required<Pick<DrawSceneInput, "profile" | "template">> {
  const diagnostics: SourceDiagnostic[] = [];
  const fail = (path: string, message: string) => {
    diagnostics.push({ code: "INVALID_DRAW_INPUT", path, message });
    if (diagnostics.length >= LIMITS.diagnostics)
      throw new DrawSceneError("Invalid drawing request (diagnostic limit reached).", diagnostics);
  };
  const record = (value: unknown, path: string): value is VisualRecord => {
    budget?.charge("values", 1, path || "/");
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      fail(path || "/", "Expected a visual record.");
      return false;
    }
    return true;
  };
  const closed = (value: unknown, path: string, keys: readonly string[], required: readonly string[] = []): value is VisualRecord => {
    if (!record(value, path)) return false;
    for (const key in value) if (Object.hasOwn(value, key)) {
      budget?.charge("values", 1, at(path, key));
      if (!keys.includes(key)) fail(at(path, key), "Unknown visual field. Pass prepared visual content, not document metadata.");
      else {
        const field = value[key];
        if (typeof field === "string") budget?.text(field, at(path, key));
      }
    }
    for (const key of required)
      if (value[key] === undefined)
        fail(at(path, key), "Required visual field is missing.");
    return true;
  };
  const strings = (value: VisualRecord, path: string, keys: readonly string[]) => {
    for (const key of keys)
      if (value[key] !== undefined && typeof value[key] !== "string")
        fail(at(path, key), "Expected visual text or an identifier string.");
  };
  const numbers = (value: VisualRecord, path: string, keys: readonly string[]) => {
    for (const key of keys)
      if (value[key] !== undefined && !Number.isFinite(value[key]))
        fail(at(path, key), "Expected a finite number.");
  };
  const booleans = (value: VisualRecord, path: string, keys: readonly string[]) => {
    for (const key of keys)
      if (value[key] !== undefined && typeof value[key] !== "boolean")
        fail(at(path, key), "Expected a boolean.");
  };
  const choice = (value: unknown, path: string, values: readonly unknown[]) => {
    if (!values.includes(value)) fail(path, `Expected one of: ${values.join(", ")}.`);
  };
  const optionalChoice = (value: VisualRecord, path: string, key: string, values: readonly unknown[]) => {
    if (value[key] !== undefined) choice(value[key], at(path, key), values);
  };
  const range = (value: unknown, path: string, min: number, max: number) => {
    if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max)
      fail(path, `Expected a finite number from ${min} to ${max}.`);
  };
  const list = (value: unknown, path: string, visit: VisitValue) => {
    if (!Array.isArray(value)) { fail(path, "Expected an array."); return; }
    budget?.list(value.length, path);
    budget?.charge("values", value.length, path);
    // Visit holes as undefined too: a sparse array is not a list of visual records.
    for (let index = 0; index < value.length; index++) visit(value[index], at(path, index));
  };
  const catalog = (value: unknown, path: string, visit: VisitValue) => {
    if (record(value, path)) {
      let count = 0;
      for (const id in value) if (Object.hasOwn(value, id)) {
        budget?.list(++count, path); budget?.charge("values", 1, at(path, id)); budget?.text(id, at(path, id));
        const entry = value[id];
        if (typeof entry === "string") budget?.text(entry, at(path, id));
        visit(value[id], at(path, id));
      }
    }
  };
  const textList = (value: unknown, path: string) => list(value, path, (item, location) => {
    if (typeof item !== "string") fail(location, "Expected an identifier string.");
    else budget?.text(item, location);
  });
  const numericTuple = (value: unknown, path: string, lengths: readonly number[], check: (value: number, path: string, index: number) => void = () => {}) => {
    if (!Array.isArray(value) || !lengths.includes(value.length)) {
      fail(path, `Expected a numeric tuple with ${lengths.join(" or ")} entries.`);
      return;
    }
    budget?.charge("values", value.length, path);
    for (let index = 0; index < value.length; index++) {
      const item: unknown = value[index], p = at(path, index);
      if (typeof item !== "number" || !Number.isFinite(item)) fail(p, "Expected a finite number.");
      else check(item, p, index);
    }
  };
  const cell = (value: unknown, path: string, lengths: readonly number[]) => numericTuple(value, path, lengths, (n, p, i) => {
    if (!Number.isSafeInteger(n) || n < (i === 2 ? 1 : 0) || n > (i === 2 ? LIMITS.gridTracks : LIMITS.gridTracks - 1))
      fail(p, i === 2 ? `Expected an integer span in [1, ${LIMITS.gridTracks}].` : `Expected an integer track index in [0, ${LIMITS.gridTracks - 1}].`);
  });
  const point = (value: unknown, path: string) => {
    if (closed(value, path, ["x", "y"], ["x", "y"]))
      for (const key of ["x", "y"]) range(value[key], at(path, key), -LIMITS.inputCoordinate, LIMITS.inputCoordinate);
  };
  const port = (value: unknown, path: string) => {
    if (closed(value, path, ["side", "at"], ["side", "at"])) {
      choice(value.side, at(path, "side"), sides);
      range(value.at, at(path, "at"), 0.1, 0.9);
    }
  };
  const noteCopy = (value: unknown, path: string) => {
    if (closed(value, path, ["id", "text"], ["id", "text"])) strings(value, path, ["id", "text"]);
  };

  function hint(value: unknown, path: string) {
    if (!closed(value, path, ["row", "column", "lane", "mainPath", "node", "place", "below", "rightOf"])) return;
    const forms = ["row", "column", "lane", "mainPath", "place", "below", "rightOf"].filter(key => value[key] !== undefined);
    if (forms.length !== 1) fail(path, "Expected exactly one layout hint form.");
    strings(value, path, ["node", "below", "rightOf"]);
    optionalChoice(value, path, "place", sides);
    for (const key of ["row", "column", "lane", "mainPath"])
      if (value[key] !== undefined) textList(value[key], at(path, key));
    if (forms.length === 1) {
      const nodeForm = ["place", "below", "rightOf"].includes(forms[0]);
      if (nodeForm && value.node === undefined) fail(at(path, "node"), "A relative hint requires a node.");
      if (!nodeForm && value.node !== undefined) fail(at(path, "node"), "A list hint cannot also specify a node.");
    }
  }
  function layout(value: unknown, path: string, template: unknown, profile: unknown) {
    if (!closed(value, path, ["family", "mode", "direction", "hints", "nodeHints", "positions", "routes", "grid", "areas", "presentation"], ["family"])) return;
    choice(value.family, at(path, "family"), ["semantic", "decision", "sequence", "component"]);
    optionalChoice(value, path, "mode", ["auto", "grid", "explicit"]);
    optionalChoice(value, path, "direction", ["LR", "TB"]);
    if (value.hints !== undefined) list(value.hints, at(path, "hints"), hint);
    if (value.nodeHints !== undefined)
      catalog(value.nodeHints, at(path, "nodeHints"), (item, p) => {
        if (closed(item, p, ["lane", "order", "rank"])) numbers(item, p, ["lane", "order", "rank"]);
      });
    if (value.positions !== undefined) catalog(value.positions, at(path, "positions"), point);
    if (value.routes !== undefined)
      catalog(value.routes, at(path, "routes"), (route, p) => {
        if (!closed(route, p, ["sourceSide", "targetSide", "waypoints"], ["sourceSide", "targetSide"])) return;
        for (const key of ["sourceSide", "targetSide"]) choice(route[key], at(p, key), sides);
        if (route.waypoints !== undefined) list(route.waypoints, at(p, "waypoints"), point);
      });
    if (value.grid !== undefined && closed(value.grid, at(path, "grid"), ["cells", "gap"], ["cells"])) {
      const p = at(path, "grid");
      catalog(value.grid.cells, at(p, "cells"), (value, cp) => cell(value, cp, [2]));
      if (value.grid.gap !== undefined) numericTuple(value.grid.gap, at(p, "gap"), [2], (n, gp) => {
        if (n <= 0 || n > LIMITS.inputCoordinate) fail(gp, `Expected a positive grid gap at most ${LIMITS.inputCoordinate}.`);
      });
    }
    if (value.areas !== undefined)
      list(value.areas, at(path, "areas"), (area, p) => {
        if (!closed(area, p, ["id", "title", "nodeIds", "parentId", "subtitle", "style", "notes"], ["id", "title", "nodeIds"])) return;
        strings(area, p, ["id", "title", "parentId", "subtitle"]);
        optionalChoice(area, p, "style", ["dashed", "tinted", "outline"]);
        textList(area.nodeIds, at(p, "nodeIds"));
        if (area.notes !== undefined) list(area.notes, at(p, "notes"), noteCopy);
      });
    if (value.presentation !== undefined) {
      const presentation = value.presentation, p = at(path, "presentation");
      if (!closed(presentation, p, ["nodeSizes", "relations", "routing", "accent", "nodeTones", "nodeAppearance", "cardWidthPolicy", "nodeWidths"], ["nodeSizes", "relations", "routing"])) return;
      strings(presentation, p, ["accent"]);
      const widthControl = supportsCardWidthControl(profile) && supportsCardWidthControl(template);
      if (presentation.cardWidthPolicy !== undefined) {
        const policy = presentation.cardWidthPolicy, pp = at(p, "cardWidthPolicy");
        if (!widthControl) fail(pp, "Card width policy requires a title-first profile or task-card-v1.");
        if (closed(policy, pp, ["mode", "maxWidth", "hexagonMaxWidth"], ["mode"])) {
          choice(policy.mode, at(pp, "mode"), ["tier", "fit-title"]);
          for (const field of ["maxWidth", "hexagonMaxWidth"]) {
            if (policy.mode === "tier" && Object.hasOwn(policy, field)) fail(at(pp, field), "Width caps require fit-title mode.");
            if (policy.mode === "fit-title" && policy[field] !== undefined) range(policy[field], at(pp, field), FIT_TITLE_MIN_CAP, FIT_TITLE_MAX_CAP);
          }
        }
      }
      if (presentation.nodeWidths !== undefined) {
        const wp = at(p, "nodeWidths");
        if (!widthControl) fail(wp, "Node widths require a title-first profile or task-card-v1.");
        catalog(presentation.nodeWidths, wp, (width, ep) => range(width, ep, NODE_WIDTH_MIN, NODE_WIDTH_MAX));
      }
      if (presentation.nodeAppearance !== undefined) {
        if (!supportsNodeAppearance(profile) || !supportsNodeAppearance(template)) fail(at(p, 'nodeAppearance'), 'This template does not support per-node appearance.');
        catalog(presentation.nodeAppearance, at(p, 'nodeAppearance'), (entry, ep) => {
          if (!closed(entry, ep, appearanceFields)) return;
          if (!appearanceFields.some(field => entry[field] !== undefined)) fail(ep, 'An appearance entry needs at least one field.');
          if (entry.iconId !== undefined && !isIconId(entry.iconId)) fail(at(ep,'iconId'), 'Unknown canonical icon ID.');
          if (entry.badge !== undefined && !validNodeBadge(entry.badge)) fail(at(ep,'badge'), 'Expected one trimmed line of 1–24 characters.');
        });
      }
      if (presentation.nodeTones !== undefined) {
        if (!supportsCardTone(template)) fail(at(p, "nodeTones"), "Card tones require editorial-v2 through editorial-v5 or task-card-v1.");
        catalog(presentation.nodeTones, at(p, "nodeTones"), (tone, tp) => choice(tone, tp, EDITORIAL_TONES));
      }
      choice(presentation.routing, at(p, "routing"), RELATION_SHAPES);
      catalog(presentation.nodeSizes, at(p, "nodeSizes"), (size, sp) => choice(size, sp, cardSizesForProfile(template)));
      catalog(presentation.relations, at(p, "relations"), (relation, rp) => {
        if (!closed(relation, rp, ["display", "line", "colour", "labelPosition", "ports", "shape"], ["display", "line", "colour"])) return;
        booleans(relation, rp, ["display"]);
        optionalChoice(relation, rp, "shape", RELATION_SHAPES);
        choice(relation.line, at(rp, "line"), strokes);
        choice(relation.colour, at(rp, "colour"), ["default", "api", "accent", "muted"]);
        if (relation.labelPosition !== undefined && relation.labelPosition !== "auto") {
          const anchor = relation.labelPosition, ap = at(rp, "labelPosition");
          if (closed(anchor, ap, ["at", "side", "gap"], ["at", "side", "gap"])) {
            range(anchor.at, at(ap, "at"), 0.1, 0.9);
            range(anchor.gap, at(ap, "gap"), 8, 24);
            choice(anchor.side, at(ap, "side"), ["above", "below", "left", "right"]);
          }
        }
        if (relation.ports !== undefined && closed(relation.ports, at(rp, "ports"), ["from", "to"]))
          for (const end of ["from", "to"])
            if (relation.ports[end] !== undefined) port(relation.ports[end], at(at(rp, "ports"), end));
      });
    }
  }

  function page(value: unknown, path: string) {
    if (!closed(value, path, ["title", "question", "eyebrow", "footer", "notes", "legend"], ["title", "notes"])) return;
    strings(value, path, ["title", "question", "eyebrow", "footer"]);
    list(value.notes, at(path, "notes"), (note, p) => {
      if (!closed(note, p, ["id", "text", "area", "cell", "below", "tone", "groupOffset"], ["id", "text"])) return;
      strings(note, p, ["id", "text", "area", "below"]);
      optionalChoice(note, p, "tone", ["normal", "aside"]);
      if (note.cell !== undefined) cell(note.cell, at(p, "cell"), [2, 3]);
      if (note.groupOffset !== undefined && closed(note.groupOffset, at(p, "groupOffset"), ["dx", "dy"], ["dx", "dy"]))
        for (const key of ["dx", "dy"]) range(note.groupOffset[key], at(at(p, "groupOffset"), key), -LIMITS.inputCoordinate, LIMITS.inputCoordinate);
    });
    if (value.legend !== undefined && value.legend !== false) {
      const legend = value.legend, p = at(path, "legend");
      if (!closed(legend, p, ["mode", "title", "position", "items", "cardAnatomy"], ["mode"])) return;
      strings(legend, p, ["title"]);
      choice(legend.mode, at(p, "mode"), ["auto", "declared"]);
      optionalChoice(legend, p, "position", ["bottom", "bottom-right"]);
      if (legend.cardAnatomy !== undefined && typeof legend.cardAnatomy !== "boolean") {
        const ap = at(p, "cardAnatomy");
        if (closed(legend.cardAnatomy, ap, ["title", "slots", "note"])) {
          strings(legend.cardAnatomy, ap, ["title", "note"]);
          if (legend.cardAnatomy.slots !== undefined) {
            textList(legend.cardAnatomy.slots, at(ap, "slots"));
            if (Array.isArray(legend.cardAnatomy.slots) && (legend.cardAnatomy.slots.length < 1 || legend.cardAnatomy.slots.length > 4)) {
              fail(at(ap, "slots"), "Expected 1–4 card anatomy slots.");
            }
          }
        }
      }
      if (legend.mode === "auto" && legend.items !== undefined)
        fail(at(p, "items"), "Automatic legend cannot declare items.");
      if (legend.mode === "declared" || legend.items !== undefined)
        list(legend.items, at(p, "items"), (item, ip) => {
          if (!closed(item, ip, ["id", "label", "sample"], ["id", "label", "sample"])) return;
          strings(item, ip, ["id", "label"]);
          const sp = at(ip, "sample");
          const sample = item.sample;
          if (closed(sample, sp, ["node", "relation", "area"])) {
            const keys = ["node", "relation", "area"].filter(key => sample[key] !== undefined);
            if (keys.length !== 1) fail(sp, "A legend sample requires exactly one node, relation or area.");
            strings(sample, sp, ["node", "relation", "area"]);
          }
        });
    }
  }

  // A zero stroke is replaced during official restore. The native key leaves
  // eight units between a role swatch and its label.
  function guideStrokeWidth(width: unknown, path: string) {
    if (width !== undefined && (typeof width !== 'number' || !Number.isFinite(width) || width <= 0 || width > 8))
      fail(path, 'Guide stroke width must be greater than zero and at most 8.');
  }

  function guide(value: unknown, path: string, profile: unknown) {
    const keys = ["title", "scope", "roles", "relationKeys", "fillLabel", "appearance", "claims", "orderHint"];
    if (!closed(value, path, keys, keys)) return;
    strings(value, path, ["title", "scope", "fillLabel", "appearance", "claims", "orderHint"]);
    list(value.roles, at(path, "roles"), (role, p) => {
      if (!closed(role, p, ["id", "label", "shape", "glyph", "iconId", "body", "fill", "stroke", "ink", "panel", "roundness", "strokeStyle", "strokeWidth"], ["id", "label", "shape", "fill", "stroke", "ink", "panel"])) return;
      strings(role, p, ["id", "label", "fill", "stroke", "ink", "panel"]);
      choice(role.shape, at(p, "shape"), ["rectangle", "diamond", "ellipse"]);
      optionalChoice(role, p, "glyph", glyphs);
      if (role.iconId !== undefined && (!supportsNodeAppearance(profile) || !isIconId(role.iconId)))
        fail(at(p,'iconId'), 'Expected a supported profile and canonical icon ID.');
      optionalChoice(role, p, "body", ["rectangle", "hexagon", "cylinder", "document"]);
      optionalChoice(role, p, "strokeStyle", strokes);
      guideStrokeWidth(role.strokeWidth, at(p, "strokeWidth"));
      if (role.roundness !== undefined && role.roundness !== null && closed(role.roundness, at(p, "roundness"), ["type", "value"], ["type"])) {
        choice(role.roundness.type, at(at(p, "roundness"), "type"), [1, 2, 3]);
        if (role.roundness.value !== undefined)
          range(role.roundness.value, at(at(p, "roundness"), "value"), 0, LIMITS.inputCoordinate);
      }
    });
    list(value.relationKeys, at(path, "relationKeys"), (relation, p) => {
      if (!closed(relation, p, ["id", "label", "stroke", "arrowhead", "startArrowhead", "strokeStyle", "strokeWidth"], ["id", "label", "stroke", "arrowhead"])) return;
      strings(relation, p, ["id", "label", "stroke"]);
      choice(relation.arrowhead, at(p, "arrowhead"), arrowheads);
      optionalChoice(relation, p, "startArrowhead", arrowheads);
      optionalChoice(relation, p, "strokeStyle", strokes);
      guideStrokeWidth(relation.strokeWidth, at(p, "strokeWidth"));
    });
  }

  // Record shape is already admitted before following visual references. Keeping
  // this pass separate avoids dereferencing malformed records or running layout.
  function visualReferences(value: DrawSceneInput, nodeIds: Set<string>, edgeIds: Set<string>) {
    const identity = (id: string, path: string) => {
      budget?.charge("values", 1, path);
      if (!id) { fail(path, "A visual identity must be nonempty."); return; }
      try { encodeURIComponent(id); }
      catch { fail(path, "A visual identity must contain well-formed Unicode."); }
    };
    const identities = (items: readonly { id: string }[], path: string) => {
      const seen = new Set<string>();
      for (const [index, item] of items.entries()) {
        const p = at(at(path, index), "id");
        identity(item.id, p);
        if (seen.has(item.id)) fail(p, "Visual identities must be unique in this namespace.");
        seen.add(item.id);
      }
      return seen;
    };
    const reference = (id: string, known: ReadonlySet<string>, path: string, namespace: string) => {
      budget?.charge("values", 1, path);
      if (!known.has(id)) fail(path, `Expected an existing ${namespace} identity.`);
    };
    const keys = (catalog: Readonly<Record<string, unknown>> | undefined, known: ReadonlySet<string>, path: string, namespace: string) => {
      for (const id of Object.keys(catalog ?? {})) reference(id, known, at(path, id), namespace);
    };
    const members = (ids: readonly string[], known: ReadonlySet<string>, path: string, namespace: string) => {
      const seen = new Set();
      for (const [index, id] of ids.entries()) {
        reference(id, known, at(path, index), namespace);
        if (seen.has(id)) fail(at(path, index), "A membership list cannot repeat an identity.");
        seen.add(id);
      }
    };
    identity(value.id, "/id");
    identities(value.nodes, "/nodes");
    identities(value.edges, "/edges");
    const layout = value.layout, areas = layout.areas ?? [];
    const areaIds = identities(areas, "/layout/areas");
    for (const [index, area] of areas.entries())
      identities(area.notes ?? [], `/layout/areas/${index}/notes`);
    identities(value.page?.notes ?? [], "/page/notes");
    const legend = value.page?.legend || undefined;
    identities(legend?.items ?? [], "/page/legend/items");
    identities(value.guide?.roles ?? [], "/guide/roles");
    identities(value.guide?.relationKeys ?? [], "/guide/relationKeys");
    // Invalid/duplicate identities must not become ambiguous map keys below.
    if (diagnostics.length) return;

    for (const key of ["nodeHints", "positions"] as const)
      keys(layout[key], nodeIds, at("/layout", key), "node");
    keys(layout.routes, edgeIds, "/layout/routes", "relation");
    if ((layout.presentation?.routing === 'straight' || layout.presentation?.routing === 'curved') && (!isDiagramPresentationProfile(value.profile) || layout.family !== 'semantic'))
      fail('/layout/presentation/routing', 'New shapes require a semantic C4 or editorial drawing.');
    for (const edge of value.edges) {
      const relation = layout.presentation?.relations?.[edge.id];
      const declaredShape = relation?.shape ?? layout.presentation?.routing;
      if (declaredShape && ['straight', 'curved'].includes(declaredShape) && (!isDiagramPresentationProfile(value.profile) || layout.family !== 'semantic'))
        fail('/layout/presentation', 'Straight and curved shapes require a semantic C4 or editorial drawing.');
      const shape = effectiveRelationShape(relation, layout.presentation?.routing);
      if (shape === 'straight' && layout.routes?.[edge.id]?.waypoints !== undefined)
        fail(`/layout/routes/${edge.id}/waypoints`, 'Straight relations cannot declare waypoints.');
    }

    keys(layout.grid?.cells, nodeIds, "/layout/grid/cells", "node");
    const appearance = layout.presentation?.nodeAppearance;
    if (appearance) {
      keys(appearance, nodeIds, "/layout/presentation/nodeAppearance", "node");
      for (const node of value.nodes) {
        if (!Object.hasOwn(appearance, node.id)) continue;
        const shape = appearance[node.id].shape;
        const role = node.technical.type === 'Data Store' ? 'store' : node.technical.type === 'Artifact' ? 'artifact'
          : node.kind === 'decision' ? 'decision' : node.kind === 'component' && node.technical.type === 'Component' ? 'component' : undefined;
        if (shape !== undefined && !validNodeShape(shape, role))
          fail(at(at('/layout/presentation/nodeAppearance', node.id), 'shape'), 'Shape conflicts with the declared role.');
      }
    }
    keys(layout.presentation?.nodeWidths, nodeIds, "/layout/presentation/nodeWidths", "node");
    keys(layout.presentation?.nodeSizes, nodeIds, "/layout/presentation/nodeSizes", "node");
    keys(layout.presentation?.nodeTones, nodeIds, "/layout/presentation/nodeTones", "node");
    if (layout.presentation?.accent && Object.hasOwn(layout.presentation.nodeTones ?? {}, layout.presentation.accent))
      fail("/layout/presentation/accent", "A card cannot have both a tone and the author accent.");
    keys(layout.presentation?.relations, edgeIds, "/layout/presentation/relations", "relation");
    if (layout.presentation?.accent !== undefined)
      reference(layout.presentation.accent, nodeIds, "/layout/presentation/accent", "node");
    for (const [index, hint] of (layout.hints ?? []).entries()) {
      const p = `/layout/hints/${index}`;
      for (const key of ["row", "column", "lane"] as const) {
        const ids = hint[key];
        if (ids !== undefined) members(ids, nodeIds, at(p, key), "node");
      }
      for (const key of ["node", "below", "rightOf"] as const) {
        const id = hint[key];
        if (id !== undefined) reference(id, nodeIds, at(p, key), "node");
      }
    }
    const byId = new Map(areas.map(area => [area.id, area]));
    const parents = new Set(areas.map(area => area.parentId));
    for (const [index, area] of areas.entries()) {
      const p = `/layout/areas/${index}`;
      members(area.nodeIds, nodeIds, at(p, "nodeIds"), "node");
      if (area.parentId !== undefined) reference(area.parentId, areaIds, at(p, "parentId"), "area");
      if (!area.nodeIds.length && !parents.has(area.id))
        fail(at(p, "nodeIds"), "An area needs a node or a child area to define its bounds.");
      // This is containment structure, not the relation graph or a layout solver.
      const ancestors = new Set([area.id]);
      let parent = area.parentId;
      while (parent !== undefined) {
        budget?.charge("comparisons", 1, at(p, "parentId"));
        if (budget && ancestors.size >= LIMITS.areaDepth)
          resourceLimit(at(p, "parentId"), `Area containment exceeds ${LIMITS.areaDepth} levels.`);
        if (ancestors.has(parent)) {
          fail(at(p, "parentId"), "Area parents must form an acyclic forest.");
          break;
        }
        ancestors.add(parent);
        parent = byId.get(parent)?.parentId;
      }
    }
    if (layout.mode === "grid") {
      if (!layout.grid) fail("/layout/grid", "Grid mode requires a grid with node cells.");
      else for (const id of nodeIds)
        if (!Object.hasOwn(layout.grid.cells, id))
          fail(at("/layout/grid/cells", id), "Grid mode requires a cell for every node.");
    }
    const columns = layout.grid ? Math.max(-1, ...Object.values(layout.grid.cells).map(cell => cell[1])) + 1 : 0;
    for (const [index, note] of (value.page?.notes ?? []).entries()) {
      const p = `/page/notes/${index}`;
      if (note.below !== undefined) reference(note.below, nodeIds, at(p, "below"), "node");
      if (note.area !== undefined) reference(note.area, areaIds, at(p, "area"), "area");
      if (note.cell !== undefined) {
        if (layout.mode !== "grid" || !layout.grid) fail(at(p, "cell"), "A note cell requires an active grid.");
        else {
          const column = note.cell[1], span = note.cell[2] ?? 1;
          if (column >= columns) fail(at(at(p, "cell"), 1), "The note column must exist in the node grid.");
          else if (span > columns - column) fail(at(at(p, "cell"), 2), "The note span must fit within the node grid columns.");
        }
      }
    }
    for (const [index, item] of (legend?.items ?? []).entries()) {
      const p = `/page/legend/items/${index}/sample`;
      for (const [key, known] of [["node", nodeIds], ["relation", edgeIds], ["area", areaIds]] as const)
        if (item.sample[key] !== undefined) reference(item.sample[key], known, at(p, key), key);
    }
  }

  if (closed(input, "", ["id", "title", "description", "profile", "template", "nodes", "edges", "layout", "page", "guide"], ["id", "title", "profile", "nodes", "edges", "layout"])) {
    choice(input.profile, "/profile", profiles);
    optionalChoice(input, "", "template", profiles);
    if (typeof input.id !== "string" || !input.id) fail("/id", "Drawing identity is required.");
    strings(input, "", ["title", "description"]);
    // Card copy follows the effective saved template. The ArchiMate profile also
    // consumes notation in relation styling and the native reading-key path.
    const template = input.template ?? input.profile;
    const needsResponsibility = template === "c4-2b" || template === "compact-b-structure-v1" || template === "compact-b-scenario-candidate-v1";
    const needsNodeNotation = template === "archimate-application-v1" || input.profile === "archimate-application-v1";
    const needsEdgeNotation = input.profile === "archimate-application-v1";
    const nodeIds = new Set<string>(), edgeIds = new Set<string>();
    list(input.nodes, "/nodes", (node, p) => {
      if (!closed(node, p, ["id", "label", "kind", "status", "technical", "notation", "invalidRole"], ["id", "label", "kind", "status", "technical"])) return;
      if (typeof node.id !== "string" || !node.id || nodeIds.has(node.id)) fail(at(p, "id"), "Node identities must be nonempty and unique.");
      if (typeof node.id === "string") nodeIds.add(node.id);
      strings(node, p, ["label", "kind"]);
      choice(node.status, at(p, "status"), ["current", "proposed", "unknown"]);
      booleans(node, p, ["invalidRole"]);
      const tp = at(p, "technical");
      if (closed(node.technical, tp, ["type", "responsibility", "outcome", "technology", "language", "tag", "external"], needsResponsibility ? ["responsibility"] : [])) {
        strings(node.technical, tp, ["type", "responsibility", "outcome", "technology", "language", "tag"]);
        booleans(node.technical, tp, ["external"]);
        if (node.technical.outcome !== undefined && template !== "task-card-v1") fail(at(tp, "outcome"), "Outcome text requires task-card-v1.");
        if (node.technical.outcome !== undefined && (typeof node.technical.outcome !== "string"
          || !node.technical.outcome.trim() || node.technical.outcome.length > 240))
          fail(at(tp, "outcome"), "Expected 1–240 characters of outcome text.");
      }
      if (needsNodeNotation && node.notation === undefined)
        fail(at(p, "notation"), "This profile or template requires prepared node notation.");
      if (node.notation !== undefined && closed(node.notation, at(p, "notation"), ["type"], ["type"])) strings(node.notation, at(p, "notation"), ["type"]);
    });
    if (Array.isArray(input.nodes) && !input.nodes.length) fail("/nodes", "A drawing needs nodes.");
    list(input.edges, "/edges", (edge, p) => {
      if (!closed(edge, p, ["id", "from", "to", "label", "kind", "status", "displayText", "authoredText", "technology", "condition", "order", "notation"], ["id", "from", "to", "label", "kind", "status", "displayText", "authoredText"])) return;
      if (typeof edge.id !== "string" || !edge.id || edgeIds.has(edge.id)) fail(at(p, "id"), "Relation identities must be nonempty and unique.");
      if (typeof edge.id === "string") edgeIds.add(edge.id);
      for (const end of ["from", "to"]) {
        const endpoint = edge[end];
        if (typeof endpoint !== "string" || !nodeIds.has(endpoint)) fail(at(p, end), "Relation endpoint must name a known node.");
      }
      strings(edge, p, ["label", "kind", "displayText", "authoredText", "technology", "condition"]);
      choice(edge.status, at(p, "status"), ["current", "proposed", "unknown"]);
      numbers(edge, p, ["order"]);
      if (needsEdgeNotation && edge.notation === undefined)
        fail(at(p, "notation"), "The ArchiMate profile requires prepared relation notation.");
      if (edge.notation !== undefined && closed(edge.notation, at(p, "notation"), ["type", "mode", "owner"], ["type"])) strings(edge.notation, at(p, "notation"), ["type", "mode", "owner"]);
    });
    layout(input.layout, "/layout", template, input.profile);
    if (input.page !== undefined) page(input.page, "/page");
    if (input.guide !== undefined) guide(input.guide, "/guide", input.profile);
    else if (!isDiagramPresentationProfile(input.profile)) fail("/guide", "Prepared reading-key content is required.");
    if (!diagnostics.length) {
      // Shape validation above admits the visual fields before any reference traversal.
      const admitted = input as unknown as DrawSceneInput;
      if (budget?.purpose === "build") reserveCompositionWork(admitted, budget, "/layout");
      visualReferences(admitted, nodeIds, edgeIds);
      if (!diagnostics.length) return { ...admitted,
        presentationProfile: admitted.profile === "legacy" ? undefined : admitted.profile,
        template: admitted.template ?? admitted.profile,
      };
    }
  }
  throw new DrawSceneError("Invalid drawing request.", diagnostics);
}
