import { describe, expect, it } from "vitest";
import { toDrawing } from "../../src/source/index.js";
import { buildScene } from "../../src/scene/index.js";
import {
  inspectPresentation,
  diagramRoute,
  inspectSceneLayout,
  measureRoute,
  reconcilePresentation,
} from "../../src/geometry/index.js";
import {
  cascadiaTextWidth,
  nativeTextWidth,
} from "../../src/presentation/cards/text.js";
import type { DiagramSource } from "../../src/source/types.js";
import { drawingModel } from "../../src/scene/input.js";
import { anchoredLabelBox } from "../../src/presentation/relationLabels.js";
import { paintedTextBox } from "../../src/presentation/layoutDiagnostics.js";
import {
  createWorkBudget,
  DRAW_RESOURCE_LIMITS,
  LayoutResourceError,
} from "../../src/limits.js";
import { snapshot } from "../geometry/helpers.js";

const labelSource = (profile: DiagramSource["profile"]): DiagramSource => ({
  schemaVersion: 1,
  id: `label-${profile}`,
  title: "Label metric",
  question: "Does the label fit?",
  profile,
  ...(profile === "editorial-v1" ? { accent: "source" } : {}),
  nodes: [
    { id: "source", label: "Source" },
    { id: "target", label: "Target" },
  ],
  relations: [
    {
      id: "route",
      from: "source",
      to: "target",
      label: "starts checkout",
      ports: { from: { side: "right" }, to: { side: "left" } },
    },
  ],
  layout: {
    mode: "explicit", routing: "orthogonal",
    positions: { source: { x: 80, y: 80 }, target: { x: 800, y: 80 } },
  },
  page: { legend: false },
});

describe("rendered relation-label metrics", () => {
  it("uses Cascadia's actual monospaced advance without splitting graphemes", () => {
    expect(cascadiaTextWidth("starts checkout", 15)).toBeCloseTo(
      131.8359375,
      8,
    );
    expect(cascadiaTextWidth("е\u0308", 15)).toBeCloseTo(8.7890625, 8);
  });

  it("allocates fresh labels and masks from their rendered font while preserving C4 Helvetica", () => {
    const editorialInput = toDrawing(labelSource("editorial-v1"));
    const editorialBuild = buildScene(editorialInput);
    const editorialLabel = editorialBuild.elements.find(
      (element) => element.id === "lm:edge:route:label",
    )!;
    const editorialMask = editorialBuild.elements.find(
      (element) => element.id === "lm:edge:route:label-mask",
    )!;
    expect(editorialLabel.fontFamily).toBe(3);
    expect(editorialLabel.width).toBeCloseTo(
      cascadiaTextWidth("starts checkout", 15) + 2,
      8,
    );
    expect(editorialMask.width).toBeCloseTo(editorialLabel.width! + 8, 8);
    expect(inspectPresentation(editorialInput, snapshot(editorialBuild)).valid).toBe(
      true,
    );

    const changed = snapshot(editorialBuild);
    const changedLabel = changed.elements.find(
      (element) => element.id === "lm:edge:route:label",
    )!;
    const changedMask = changed.elements.find(
      (element) => element.id === "lm:edge:route:label-mask",
    )!;
    changedLabel.width! -= 10;
    changedMask.width! -= 10;
    expect(
      inspectPresentation(editorialInput, changed).diagnostics.some(
        (diagnostic) => diagnostic.code === "EDGE_LABEL_GEOMETRY_CHANGED",
      ),
    ).toBe(true);

    const c4Build = buildScene(toDrawing(labelSource("c4-reference-v1")));
    const c4Label = c4Build.elements.find(
      (element) => element.id === "lm:edge:route:label",
    )!;
    expect(c4Label.fontFamily).toBe(2);
    expect(c4Label.width).toBeCloseTo(
      nativeTextWidth("starts checkout", 14) + 2,
      8,
    );
  });

  it("accepts the legacy editorial width only for cold compatibility and preserves an admitted baseline width", () => {
    const input = toDrawing(labelSource("editorial-v1"));
    const fresh = snapshot(buildScene(input));
    const legacy = structuredClone(fresh);
    const label = legacy.elements.find((element) => element.id === "lm:edge:route:label")!;
    const mask = legacy.elements.find((element) => element.id === "lm:edge:route:label-mask")!;
    const arrow = legacy.elements.find((element) => element.id === "lm:edge:route:arrow")!;
    const width = nativeTextWidth("starts checkout", 15) + 2;
    const box = anchoredLabelBox(
      arrow.points!.map(([x, y]) => [arrow.x + x, arrow.y + y]),
      width,
      label.height!,
      legacy.geometry.labelAnchors[arrow.id],
    );
    Object.assign(label, box);
    Object.assign(mask, {
      x: box.x - 4,
      y: box.y - 4,
      width: box.width + 8,
      height: box.height + 8,
    });

    expect(inspectPresentation(input, legacy).valid).toBe(true);
    const live = inspectPresentation(input, legacy, { baseline: fresh });
    expect(live.valid).toBe(false);
    expect(live.diagnostics.some((diagnostic) => diagnostic.code === "EDGE_LABEL_GEOMETRY_CHANGED")).toBe(true);
    expect(reconcilePresentation(input, fresh, legacy).status).toBe("refused");
    expect(inspectPresentation(input, legacy, { baseline: legacy }).valid).toBe(true);
    expect(reconcilePresentation(input, legacy, legacy).status).toBe("unchanged");
  });
});

it("default-port routing clears the displayed area heading without changing endpoints", async () => {
  const { createLayoutRuntime } = await import(
    "../../src/graph-layout/engines-node.js"
  );
  const input = toDrawing({
    schemaVersion: 1,
    id: "area-route",
    title: "Area route",
    question: "Does the route clear the heading?",
    profile: "c4-reference-v1",
    nodes: [
      { id: "outside", label: "Outside" },
      { id: "inside", label: "Inside" },
    ],
    relations: [
      { id: "enter", from: "outside", to: "inside", label: "enters" },
    ],
    areas: [{ id: "zone", title: "Protected heading", nodes: ["inside"] }],
    layout: {
      mode: "explicit", routing: "orthogonal",
      positions: { outside: { x: 200, y: -220 }, inside: { x: 200, y: 200 } },
    },
    page: { legend: false },
  });
  const build = buildScene(input, { runtime: await createLayoutRuntime() });
  const arrow = build.elements.find(
    (element) => element.id === "lm:edge:enter:arrow",
  )!;
  const heading = build.elements.find(
    (element) => element.id === "lm:area:area-route:zone:title",
  )!;
  const route = measureRoute(arrow);
  const paintedHeading = paintedTextBox(heading as any, createWorkBudget("inspection"))!;
  expect(
    route.intersectsBox({
      left: paintedHeading.x - 4,
      top: paintedHeading.y - 4,
      right: paintedHeading.x + paintedHeading.width + 4,
      bottom: paintedHeading.y + paintedHeading.height + 4,
    }),
  ).toBe(false);
  const source = build.elements.find(
    (element) => element.id === "lm:node:outside:shape",
  )!;
  const target = build.elements.find(
    (element) => element.id === "lm:node:inside:shape",
  )!;
  const onBoundary = (point: [number, number], box: typeof source) =>
    point[0] >= box.x! && point[0] <= box.x! + box.width! &&
    point[1] >= box.y! && point[1] <= box.y! + box.height! &&
    (point[0] === box.x || point[0] === box.x! + box.width ||
      point[1] === box.y || point[1] === box.y! + box.height);
  expect(onBoundary(route.start, source)).toBe(true);
  expect(onBoundary(route.end, target)).toBe(true);
});

it("refuses a default-port route when no bounded candidate clears the area heading", async () => {
  const { createLayoutRuntime } = await import(
    "../../src/graph-layout/engines-node.js"
  );
  const runtime = await createLayoutRuntime();
  const source: DiagramSource = {
    schemaVersion: 1,
    id: "blocked-heading",
    title: "Blocked heading",
    question: "Can the route leave its card without crossing protected text?",
    profile: "c4-reference-v1",
    nodes: [{ id: "a", label: "A" }, { id: "b", label: "B" }, { id: "c", label: "C" }],
    relations: [{ id: "ab", from: "a", to: "b" }],
    areas: [{ id: "area", title: Array.from({ length: 7 }, () => "Protected area heading blocks route").join("\n"), nodes: ["b", "c"] }],
    layout: { mode: "explicit", routing: "orthogonal", positions: { a: { x: 200, y: 0 }, b: { x: 200, y: 800 }, c: { x: 700, y: 800 } } },
    page: { legend: false },
  };
  const initial = buildScene(toDrawing(source), { runtime });
  const heading = initial.elements.find((element) => element.id === "lm:area:blocked-heading:area:title")!;
  const painted = paintedTextBox(heading as any, createWorkBudget("inspection"))!;
  if (source.layout.mode !== "explicit") throw new Error("Expected explicit fixture layout.");
  source.layout.positions.a = { x: painted.x + 10, y: painted.y + 20 };
  try {
    buildScene(toDrawing(source), { runtime });
    throw new Error("Expected the obstructed route to be refused.");
  } catch (error: any) {
    expect(error.diagnostics).toContainEqual(expect.objectContaining({
      code: "DEFAULT_ROUTE_TEXT_OBSTRUCTED",
      path: "/relations/ab",
    }));
  }
});

it("forwards the remaining build budget through default heading-detour candidates", () => {
  const model = drawingModel(toDrawing({
    schemaVersion: 1,
    id: "budgeted-heading",
    title: "Budgeted heading",
    question: "Does one budget reach detour generation?",
    profile: "c4-reference-v1",
    nodes: [{ id: "a", label: "A" }, { id: "b", label: "B" }],
    relations: [{ id: "ab", from: "a", to: "b" }],
    layout: {
      mode: "explicit", routing: "orthogonal",
      positions: { a: { x: 0, y: 0 }, b: { x: 0, y: 300 } },
    },
    page: { legend: false },
  }));
  const boxes = new Map([
    ["a", { x: 0, y: 0, width: 100, height: 100 }],
    ["b", { x: 0, y: 300, width: 100, height: 100 }],
  ]);
  const route = {
    points: [[50, 100], [50, 300]],
    sourceSide: "bottom",
    targetSide: "top",
  };
  const budget = createWorkBudget();
  budget.charge("candidates", DRAW_RESOURCE_LIMITS.candidates - 5, "/test");
  expect(() => (diagramRoute as any)(model, model.edges[0], route, boxes,
    [{ x: 0, y: 150, width: 100, height: 100 }], budget)).toThrow(LayoutResourceError);
});

it("preserves a necessary clear four-unit fresh corridor instead of crossing a card", () => {
  const input = toDrawing({
    schemaVersion: 1,
    id: "short-corridor",
    title: "Short corridor",
    question: "Does the clear short corridor survive?",
    profile: "c4-reference-v1",
    nodes: [{ id: "source", label: "Source" }, { id: "target", label: "Target" }],
    relations: [{ id: "route", from: "source", to: "target", label: "",
      ports: { from: { side: "right", at: 0.5 }, to: { side: "top", at: 0.5 } } }],
    layout: { mode: "explicit", routing: "orthogonal", positions: { source: { x: 80, y: 80 }, target: { x: 100, y: 200 } } },
    page: { legend: false },
  });
  const model = drawingModel(input), boxes = new Map([
    ["source", { x: 80, y: 80, width: 264, height: 112 }],
    ["target", { x: 100, y: 200, width: 264, height: 112 }],
  ]), route = {
    sourceSide: "right",
    targetSide: "top",
    points: [[344, 136], [388, 136], [388, 196], [232, 196], [232, 200]],
  };
  expect(diagramRoute(model, model.edges[0], route, boxes)).toEqual(route.points);

  const build = buildScene(input), check = inspectSceneLayout(snapshot(build));
  expect(build.diagnostics.every(diagnostic => diagnostic.code === 'ROUTE_COMPARISON_LIMIT' && diagnostic.severity === 'warning')).toBe(true);
  expect(check.counts.edgeNodeIntersections).toBe(0);
  expect(check.counts.edgeTextIntersections).toBe(0);
});

it("refuses an impossible declared-port corridor instead of crossing an endpoint card", () => {
  const model = drawingModel(toDrawing({
    schemaVersion: 1,
    id: "blocked-declared-ports",
    title: "Blocked declared ports",
    question: "Does an impossible corridor stay explicit?",
    profile: "c4-reference-v1",
    nodes: [{ id: "source", label: "Source" }, { id: "target", label: "Target" }],
    relations: [{ id: "route", from: "source", to: "target", label: "",
      ports: { from: { side: "right", at: 0.5 }, to: { side: "left", at: 0.5 } } }],
    layout: { mode: "explicit", routing: "orthogonal", positions: { source: { x: 0, y: 0 }, target: { x: 0, y: 0 } } },
    page: { legend: false },
  }));
  const boxes = new Map([
    ["source", { x: 0, y: 0, width: 100, height: 100 }],
    ["target", { x: 50, y: 0, width: 100, height: 100 }],
  ]), route = { sourceSide: "right", targetSide: "left", points: [[100, 50], [50, 50]] };

  try {
    diagramRoute(model, model.edges[0], route, boxes);
    throw new Error("Expected the impossible declared-port route to be refused.");
  } catch (error: any) {
    expect(error.diagnostics).toContainEqual(expect.objectContaining({
      code: "DECLARED_ROUTE_OBSTRUCTED",
      path: "/relations/route",
    }));
  }
});

describe("long multiline inspection", () => {
  const inspectionSnapshot = (text: string) => ({
    elements: [
      { id: "glyph", type: "rectangle", x: 0, y: 0, width: 20, height: 20, angle: 0, isDeleted: false },
      { id: "text", type: "text", x: 0, y: 0, width: 100, height: 40, angle: 0, isDeleted: false,
        text, originalText: text, fontSize: 14, fontFamily: 2, textAlign: "left" },
    ],
    geometry: {
      parts: [
        { elementId: "glyph", kind: "node", subjectId: "n", role: "icon-body" },
        { elementId: "text", kind: "node", subjectId: "n", role: "label" },
      ],
      labelAnchors: {},
      groupGeometry: {},
    },
  });

  it("inspects 150000 cold line breaks without a raw variadic RangeError", () => {
    const result = inspectSceneLayout(inspectionSnapshot("\n".repeat(150000)) as any);
    expect(result).toMatchObject({ complete: true, limited: false, unsupported: [] });
  });

  it("preserves the ordinary multiline painted-width result", () => {
    const result = inspectSceneLayout(inspectionSnapshot("short\nlonger") as any);
    expect(result).toMatchObject({ complete: true, limited: false });
    expect(result.counts.glyphTextOverlaps).toBe(1);
  });

  it("keeps aggregate text-budget exhaustion typed and incomplete", () => {
    const result = inspectSceneLayout(inspectionSnapshot("x".repeat(4_000_001)) as any);
    expect(result).toMatchObject({ complete: false, limited: true, unsupported: ["resource-budget"] });
    expect(result.diagnostics[0]).toMatchObject({ code: "LAYOUT_RESOURCE_LIMIT", path: "/scene/elements/originalText" });
  });
});
