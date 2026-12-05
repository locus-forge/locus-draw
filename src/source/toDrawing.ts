import { appearanceFields } from './nodeAppearance.js';
import type { DiagramSource, SourceHint, SourceLegend } from "./types.js";
import type { DrawSceneInput, DrawLayoutHint, LabelAnchor } from "../scene/types.js";
import { validateDiagramSource } from "./diagramSource.js";
import { C4_REFERENCE_PROFILE } from "./profiles.js";
const TYPE = Object.freeze({
  person: ["actor", "Person"],
  system: ["system", "Software System"],
  container: ["application", "Container"],
  component: ["component", "Component"],
  store: ["database", "Data Store"],
  external: ["external-system", "Software System"],
  library: ["library", "Component"],
  artifact: ["artifact", "Artifact"],
});

const RU_C4_TAG: Record<string, string> = {
  Person: "человек",
  "Software System": "программная система",
  Container: "контейнер",
  Component: "компонент",
  "Data Store": "хранилище данных",
  Artifact: "артефакт",
};

const RU_C4_EXTERNAL_TAG: Record<string, string> = {
  Person: "внешний человек",
  "Software System": "внешняя система",
  Container: "внешний контейнер",
  Component: "внешний компонент",
  "Data Store": "внешнее хранилище",
  Artifact: "внешний артефакт",
};

function defaultC4ReferenceTag(type: string, external: boolean, language: "en" | "ru") {
  if (language === "ru") {
    const label = (external ? RU_C4_EXTERNAL_TAG[type] : undefined) ?? RU_C4_TAG[type] ?? type.toLocaleLowerCase("ru-RU");
    return `«${label}»`;
  }
  return `«${type.toLocaleLowerCase("en-US")}»`;
}

function existingHint(hint: SourceHint): SourceHint {
  if ("row" in hint) return { row: [...hint.row] };
  if ("column" in hint) return { column: [...hint.column] };
  if ("lane" in hint) return { lane: [...hint.lane] };
  if ("place" in hint) return { node: hint.node, place: hint.place };
  if ("below" in hint) return { node: hint.node, below: hint.below };
  return { node: hint.node, rightOf: hint.rightOf };
}

export function toDrawing(input: DiagramSource): DrawSceneInput {
  const source = validateDiagramSource(input);
  const language = source.language ?? "en";
  const nodes = source.nodes.map((node) => {
    const [kind, type] = node.kind === "decision" ? ["decision", undefined] : TYPE[node.kind ?? "component"];
    const external = node.kind === "external" || node.external === true;
    const authoredTag = Object.hasOwn(node, "tag")
      ? node.tag
      : source.profile === C4_REFERENCE_PROFILE && type
        ? defaultC4ReferenceTag(type, external, language)
        : undefined;
    return {
      id: node.id,
      label: node.label,
      kind,
      status: node.status ?? "current",
      technical: {
        ...(type === undefined ? {} : { type }),
        responsibility: node.body ?? "",
        ...(node.outcome === undefined ? {} : { outcome: node.outcome }),
        language,
        ...(authoredTag === undefined || authoredTag === null
          ? {}
          : { tag: authoredTag }),
        ...(node.technology === undefined
          ? {}
          : { technology: node.technology }),
        ...(external ? { external: true } : {}),
      },
    };
  });
  const edges = (source.relations ?? []).map((relation) => ({
    id: relation.id,
    from: relation.from,
    to: relation.to,
    label: relation.label ?? "",
    kind: relation.kind ?? "flow",
    status: relation.status ?? "current",
    ...(relation.technology === undefined
      ? {}
      : { technology: relation.technology }),
    ...(relation.condition === undefined
      ? {}
      : { condition: relation.condition }),
  }));
  const relationChoices = Object.fromEntries(
    (source.relations ?? []).map((relation) => {
      const label = relation.label ?? "",
        technology = relation.technology ?? "";
      const display = relation.displayLabel ?? Boolean(label || technology);
      const labelPosition: "auto" | LabelAnchor =
        relation.labelPosition === undefined
          ? "auto"
          : relation.labelPosition === "auto"
            ? "auto"
            : {
                at: relation.labelPosition.at,
                side: relation.labelPosition.side,
                gap: relation.labelPosition.gap ?? 8,
              };
      const ports = relation.ports
        ? Object.fromEntries(
            Object.entries(relation.ports).map(([end, port]) => [
              end,
              {
                side: port.side,
                at: port.at ?? 0.5,
              },
            ]),
          )
        : undefined;
      return [
        relation.id,
        {
          display,
          ...(relation.shape === undefined ? {} : { shape: relation.shape }),
          line: relation.line ?? "solid",
          colour: relation.colour ?? "default",
          ...(display ? { labelPosition } : {}),
          ...(ports ? { ports } : {}),
        },
      ];
    }),
  );
  const appearances = source.nodes.flatMap(node => {
    const fields = appearanceFields.filter(field => Object.hasOwn(node, field)).map(field => [field, node[field]]);
    return fields.length ? [[node.id, Object.fromEntries(fields)]] : [];
  });
  const tones = source.nodes.flatMap(node => node.tone ? [[node.id, node.tone] as const] : []);
  const widths = source.nodes.flatMap(node => node.width === undefined ? [] : [[node.id, node.width] as const]);
  const layout: DrawSceneInput["layout"] = {
    family: "semantic",
    mode: source.layout.mode,
    presentation: {
      nodeSizes: Object.fromEntries(
        source.nodes.map((node) => [node.id, node.size ?? "normal"]),
      ),
      ...(widths.length ? { nodeWidths: Object.fromEntries(widths) } : {}),
      ...(source.layout.cardWidthPolicy ? { cardWidthPolicy: source.layout.cardWidthPolicy } : {}),
      ...(appearances.length ? {nodeAppearance: Object.fromEntries(appearances)} : {}),
      ...(tones.length && { nodeTones: Object.fromEntries(tones) }),
      relations: relationChoices,
      routing: source.layout.routing ?? "curved",
      ...(source.accent === undefined ? {} : { accent: source.accent }),
    },
  };
  if (source.layout.mode === "auto") {
    // A declared main path places the graph: one straight line from entry to
    // result, left to right unless the author chose a direction.
    layout.direction = source.layout.direction ?? (source.mainPath ? "LR" : "TB");
    const hints: DrawLayoutHint[] = (source.layout.hints ?? []).map(existingHint);
    if (source.mainPath) hints.unshift({ mainPath: [...source.mainPath] });
    if (hints.length) layout.hints = hints;
  } else if (source.layout.mode === "grid") {
    layout.grid = {
      cells: source.layout.cells,
      ...(source.layout.gap ? {gap: [...source.layout.gap]} : {}),
    };
  } else if (source.layout.mode === "explicit")
    layout.positions = source.layout.positions;
  if (source.areas?.length)
    layout.areas = source.areas.map((area) => ({
      id: area.id,
      title: area.title,
      nodeIds: [...area.nodes],
      style:
        area.style ??
        (source.profile === C4_REFERENCE_PROFILE ? "dashed" : "tinted"),
      ...(area.subtitle === undefined ? {} : { subtitle: area.subtitle }),
      ...(area.parent === undefined ? {} : { parentId: area.parent }),
      ...(area.notes === undefined
        ? {}
        : { notes: area.notes.map((note) => ({ ...note })) }),
    }));
  const routes = Object.fromEntries(
    (source.relations ?? []).flatMap((relation) => {
      const from = relation.ports?.from,
        to = relation.ports?.to;
      if (!from || !to) return [];
      return [
        [
          relation.id,
          {
            sourceSide: from.side,
            targetSide: to.side,
            ...(relation.route ? { waypoints: relation.route.waypoints } : {}),
          },
        ],
      ];
    }),
  );
  if (Object.keys(routes).length) layout.routes = routes;
  const copyCardAnatomy = (anatomy: SourceLegend["cardAnatomy"]) =>
    anatomy && typeof anatomy === "object"
      ? { ...anatomy, ...(anatomy.slots ? { slots: [...anatomy.slots] } : {}) }
      : anatomy;
  const authoredPage = source.page ?? {};
  const page: NonNullable<DrawSceneInput["page"]> = {
    title: source.title,
    ...(source.question === undefined ? {} : { question: source.question }),
    ...(authoredPage.eyebrow === undefined
      ? {}
      : { eyebrow: authoredPage.eyebrow }),
    ...(authoredPage.footer === undefined
      ? {}
      : { footer: authoredPage.footer }),
    notes: (authoredPage.notes ?? []).map((note) => ({
      ...note,
      ...(note.cell ? { cell: [...note.cell] } : {}),
    })),
    legend:
      authoredPage.legend === undefined
        ? { mode: "auto", position: "bottom" }
        : authoredPage.legend === false
          ? false
          : authoredPage.legend.mode === "auto"
            ? {
                ...authoredPage.legend,
                ...(authoredPage.legend.cardAnatomy === undefined
                  ? {}
                  : { cardAnatomy: copyCardAnatomy(authoredPage.legend.cardAnatomy) }),
              }
            : {
                ...authoredPage.legend,
                ...(authoredPage.legend.cardAnatomy === undefined
                  ? {}
                  : { cardAnatomy: copyCardAnatomy(authoredPage.legend.cardAnatomy) }),
                items: authoredPage.legend.items.map((item) => ({
                  ...item,
                  sample: { ...item.sample },
                })),
              },
  };
  return {
    id: source.id,
    title: source.title,
    ...(source.question === undefined ? {} : { description: source.question }),
    profile: source.profile,
    nodes,
    edges: edges.map((edge) => {
      const choice = relationChoices[edge.id];
      const technology = edge.technology
        ? source.profile === C4_REFERENCE_PROFILE
          ? `[${edge.technology}]`
          : edge.technology
        : "";
      const text = choice.display
        ? [edge.label, technology].filter(Boolean).join("\n")
        : "";
      return { ...edge, displayText: text, authoredText: text };
    }),
    layout,
    page,
  };
}
