import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { runInNewContext } from "node:vm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { toDrawing } from "../../src/source/index.js";
import { buildScene } from "../../src/scene/index.js";
import {
  inspectPresentation,
  reconcilePresentation,
} from "../../src/geometry/index.js";
import {
  legendStyleDiagnostics as modelLegendStyleDiagnostics,
  inspectPageScene as modelInspectPageScene,
  pageLegendElementId,
  pageSceneParts as modelPageSceneParts,
  resolvedLegend as modelResolvedLegend,
  pageNoteElementId,
  pageRoleElementId,
} from "../../src/presentation/page.js";
import { drawingModel } from "../../src/scene/input.js";
import * as pagePresentation from "../../src/presentation/page.js";
import * as resources from "../../src/limits.js";
import * as nativePresentation from "../../src/presentation/nativePresentation.js";
import type { DiagramSource, SourcePage } from "../../src/source/types.js";
import type { DrawSceneInput, PresentationSnapshot } from "../../src/scene/types.js";
import { apply, moveNode, snapshot } from "../geometry/helpers.js";

const run = promisify(execFile);
const lowerSource = (page: SourcePage, mode: "auto" | "explicit" = "auto") =>
  ({
    schemaVersion: 1,
    id: `lower-${mode}`,
    title: "Canonical lower block",
    question: "What is below the final graph?",
    profile: "c4-reference-v1",
    nodes: [
      { id: "source", label: "Source" },
      { id: "target", label: "Target" },
    ],
    relations: [
      {
        id: "route",
        from: "source",
        to: "target",
        label: "continues below cards",
        ports: { from: { side: "bottom" }, to: { side: "top" } },
      },
    ],
    layout:
      mode === "auto"
        ? { mode: "auto" }
        : {
            mode: "explicit",
            positions: {
              source: { x: 80, y: 80 },
              target: { x: 80, y: 520 },
            },
          },
    page,
  }) as DiagramSource;

const bottom = (element: any) =>
  Array.isArray(element.points)
    ? Math.max(...element.points.map((point: [number, number]) => element.y + point[1]))
    : element.y + element.height;

function lowerElements(input: DrawSceneInput, current: PresentationSnapshot) {
  const noteIds = new Set(
    (input.page?.notes ?? [])
      .filter((note) => !note.area && !note.below)
      .map((note) => pageNoteElementId(input, note.id)),
  );
  const legendPrefix = `lm:page:${encodeURIComponent(input.id)}:legend:`;
  const footerId = pageRoleElementId(input, "footer");
  return current.elements.filter((element) =>
    input.layout.mode === "auto" &&
    (noteIds.has(element.id) ||
      element.id === footerId ||
      element.id.startsWith(legendPrefix)),
  );
}

function shiftLower(
  input: DrawSceneInput,
  current: PresentationSnapshot,
  dy: number,
) {
  for (const element of lowerElements(input, current)) {
    element.y += dy;
    if (current.geometry.groupGeometry[element.id])
      current.geometry.groupGeometry[element.id].dy += dy;
  }
}

describe("automatic lower page block", () => {
  it("normalizes area-owned notes before optional free-lower finalization", async () => {
    const { createLayoutRuntime } = await import(
      "../../src/graph-layout/engines-node.js"
    );
    const runtime = await createLayoutRuntime();
    for (const freeLower of [false, true]) {
      const input = toDrawing({
        schemaVersion: 1,
        id: `area-note-${freeLower ? "free" : "only"}`,
        title: "Area note",
        question: "Does area copy stay with its shape?",
        profile: "c4-reference-v1",
        nodes: [{ id: "a", label: "A" }, { id: "b", label: "B" }],
        relations: [{ id: "ab", from: "a", to: "b", label: "calls" }],
        areas: [{ id: "core", title: "Core", nodes: ["a", "b"] }],
        layout: { mode: "auto" },
        page: { legend: false, notes: [
          { id: "core-note", text: "Core note", area: "core" },
          ...(freeLower ? [{ id: "free-note", text: "Free note" }] : []),
        ] },
      });
      const fresh = snapshot(buildScene(input, { runtime }));
      expect(inspectPresentation(input, fresh).valid, `freeLower=${freeLower}`).toBe(true);

      const areaNote = fresh.elements.find((element) => element.id.endsWith(":note:core-note"))!;
      const areaShape = fresh.elements.find((element) => element.id.endsWith(":core:shape"))!;
      expect(areaNote.x).toBeCloseTo(areaShape.x + 24, 8);
      expect(areaNote.width).toBeCloseTo(areaShape.width! - 48, 8);
      if (freeLower) {
        const lower = lowerElements(input, fresh), structural = fresh.elements.filter(
          (element) => !lower.some((candidate) => candidate.id === element.id),
        );
        expect(Math.min(...lower.map((element) => element.y))).toBeCloseTo(
          Math.max(...structural.map(bottom)) + 24,
          8,
        );
      } else {
        const moved = structuredClone(fresh);
        const movedNote = moved.elements.find((element) => element.id === areaNote.id)!;
        movedNote.y += 50;
        moved.geometry.groupGeometry[movedNote.id].dy += 50;
        expect(inspectPresentation(input, moved).valid).toBe(false);
      }
    }
  });

  it("places every supported combination after final painted geometry with canonical internal gaps", async () => {
    const { createLayoutRuntime } = await import(
      "../../src/graph-layout/engines-node.js"
    );
    const runtime = await createLayoutRuntime();
    const cases: [string, SourcePage][] = [
      [
        "ordered free notes",
        {
          legend: false,
          notes: [
            { id: "first", text: "First note" },
            { id: "second", text: "Second note" },
          ],
        },
      ],
      ["legend only", { legend: { mode: "auto" } }],
      ["footer only", { legend: false, footer: "Footer" }],
      ["legend and footer", { legend: { mode: "auto" }, footer: "Footer" }],
      [
        "empty declared legend",
        { legend: { mode: "declared", items: [] }, footer: "Footer" },
      ],
      ["no lower block", { legend: false }],
    ];
    for (const [name, page] of cases) {
      const input = toDrawing(lowerSource(page)),
        build = buildScene(input, { runtime }),
        current = snapshot(build),
        lower = lowerElements(input, current),
        structural = current.elements.filter(
          (element) => !lower.some((candidate) => candidate.id === element.id),
        );
      expect(inspectPresentation(input, current).valid, name).toBe(true);
      if (!lower.length) continue;
      expect(Math.min(...lower.map((element) => element.y)), name).toBeCloseTo(
        Math.max(...structural.map(bottom)) + 24,
        8,
      );
      const notes = lower.filter((element) => element.id.includes(":note:"));
      if (notes.length === 2)
        expect(notes[1].y - notes[0].y, name).toBeCloseTo(
          notes[0].height! + 12,
          8,
        );
    }
  });

  it("cold-opens old and new spacing with or without the optional catalog, but keeps one internal layout", async () => {
    const { createLayoutRuntime } = await import(
      "../../src/graph-layout/engines-node.js"
    );
    const input = toDrawing(
        lowerSource({
          notes: [{ id: "note", text: "Free note" }],
          legend: { mode: "declared", items: [] },
          footer: "Footer",
        }),
      ),
      fresh = snapshot(
        buildScene(input, { runtime: await createLayoutRuntime() }),
      ),
      oldSpacing = structuredClone(fresh);
    shiftLower(input, oldSpacing, 180);

    const withoutCatalog = inspectPresentation(input, oldSpacing);
    expect(withoutCatalog.valid).toBe(true);
    const persistedGroups = withoutCatalog.saveGeometry!.protectedGroups!;
    expect(
      inspectPresentation(input, oldSpacing, { persistedGroups }).valid,
    ).toBe(true);
    expect(JSON.parse(JSON.stringify(oldSpacing))).toEqual(oldSpacing);

    const brokenRow = structuredClone(oldSpacing);
    const footer = brokenRow.elements.find((element) =>
      element.id.endsWith(":role:footer"),
    )!;
    footer.y += 8;
    brokenRow.geometry.groupGeometry[footer.id].dy += 8;
    expect(inspectPresentation(input, brokenRow).valid).toBe(false);

    const liveMatchingMetadata = reconcilePresentation(
      input,
      fresh,
      oldSpacing,
    );
    expect(liveMatchingMetadata.status).toBe("refused");

    const directory = await mkdtemp(join(tmpdir(), "locus-draw-cold-"));
    try {
      const payload = join(directory, "old-spacing.json");
      await writeFile(
        payload,
        JSON.stringify({ input, snapshot: oldSpacing, persistedGroups }),
      );
      const loader = fileURLToPath(
        new URL("../geometry/block-engines-loader.mjs", import.meta.url),
      );
      const probe = fileURLToPath(
        new URL("../geometry/cold-inspect-probe.mjs", import.meta.url),
      );
      const result = await run(process.execPath, [
        "--no-warnings",
        "--import",
        "tsx",
        "--experimental-loader",
        loader,
        probe,
        payload,
      ]);
      expect(JSON.parse(result.stdout).parts).toBeGreaterThan(0);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("keeps whole-page moves valid, leaves the saved page fixed after a node edit, and keeps explicit layout strict", async () => {
    const { createLayoutRuntime } = await import(
      "../../src/graph-layout/engines-node.js"
    );
    const runtime = await createLayoutRuntime();
    const input = toDrawing(
        lowerSource({ legend: { mode: "auto" }, footer: "Footer" }),
      ),
      fresh = snapshot(buildScene(input, { runtime }));
    const wholePage = structuredClone(fresh);
    for (const element of wholePage.elements)
      if (element.groupIds?.includes(`lm:page:${input.id}:group`)) {
        element.x += 60;
        element.y += 40;
      }
    expect(
      inspectPresentation(input, wholePage, { baseline: fresh }).valid,
    ).toBe(true);

    const movedNode = structuredClone(fresh),
      beforeLower = lowerElements(input, fresh).map(({ id, x, y }) => ({ id, x, y }));
    moveNode(movedNode, "target", 80, 0);
    const reconciled = apply(
      movedNode,
      reconcilePresentation(input, fresh, movedNode),
    );
    expect(
      lowerElements(input, reconciled).map(({ id, x, y }) => ({ id, x, y })),
    ).toEqual(beforeLower);

    const fixedInput = toDrawing(
        lowerSource(
          { legend: { mode: "auto" }, footer: "Footer" },
          "explicit",
        ),
      ),
      fixed = snapshot(buildScene(fixedInput, { runtime })),
      shiftedFixed = structuredClone(fixed);
    const fixedLowerIds = new Set(
      shiftedFixed.elements
        .filter(
          (element) =>
            element.id.includes(":legend:") || element.id.endsWith(":role:footer"),
        )
        .map((element) => element.id),
    );
    for (const element of shiftedFixed.elements)
      if (fixedLowerIds.has(element.id)) {
        element.y += 180;
        shiftedFixed.geometry.groupGeometry[element.id].dy += 180;
      }
    expect(inspectPresentation(fixedInput, shiftedFixed).valid).toBe(false);
  });
});

describe("fixed bottom-right legend", () => {
  it("uses the graph right edge for narrow explicit/grid scenes and the same rule for a wide control", async () => {
    const { createLayoutRuntime } = await import(
      "../../src/graph-layout/engines-node.js"
    );
    const runtime = await createLayoutRuntime();
    const cases: [string, DiagramSource, boolean][] = [
      [
        "narrow explicit",
        {
          schemaVersion: 1,
          id: "legend-explicit-narrow",
          title: "Bottom right",
          question: "Does saved placement remain valid?",
          profile: "c4-reference-v1",
          nodes: [{ id: "a", label: "A" }, { id: "b", label: "B" }],
          layout: { mode: "explicit", positions: { a: { x: 80, y: 80 }, b: { x: 80, y: 320 } } },
          page: { legend: { mode: "auto", position: "bottom-right" } },
        },
        true,
      ],
      [
        "narrow grid",
        {
          schemaVersion: 1,
          id: "legend-grid-narrow",
          title: "Bottom right",
          question: "Does saved placement remain valid?",
          profile: "c4-reference-v1",
          nodes: [{ id: "a", label: "A" }, { id: "b", label: "B" }],
          layout: { mode: "grid", cells: { a: [0, 0], b: [1, 0] } },
          page: { legend: { mode: "auto", position: "bottom-right" } },
        },
        true,
      ],
      [
        "wide explicit control",
        {
          schemaVersion: 1,
          id: "legend-explicit-wide",
          title: "Bottom right",
          question: "Does saved placement remain valid?",
          profile: "c4-reference-v1",
          nodes: [{ id: "a", label: "A" }, { id: "b", label: "B" }],
          layout: { mode: "explicit", positions: { a: { x: 80, y: 80 }, b: { x: 800, y: 320 } } },
          page: { legend: { mode: "auto", position: "bottom-right" } },
        },
        false,
      ],
    ];
    for (const [name, source, titleIsWider] of cases) {
      const input = toDrawing(source);
      const current = snapshot(buildScene(input, { runtime }));
      const legend = current.elements.find((element) => element.id.endsWith(":legend:title:title"))!;
      const title = current.elements.find((element) => element.id.endsWith(":role:title"))!;
      const shapes = current.elements.filter((element) => ["a", "b"].some((id) => element.id === `lm:node:${id}:shape`));
      const graphRight = Math.max(...shapes.map((element) => element.x + element.width!));
      expect(legend.x + legend.width!, name).toBeCloseTo(graphRight, 8);
      expect(title.x + title.width! > graphRight, name).toBe(titleIsWider);
      expect(inspectPresentation(input, current).valid, name).toBe(true);
    }
  });
});


// The public scene input is admitted before internal page composition, as in buildScene.
const legendStyleDiagnostics = (input: DrawSceneInput) => modelLegendStyleDiagnostics(drawingModel(input));
const resolvedLegend = (input: DrawSceneInput) => modelResolvedLegend(drawingModel(input));
const pageSceneParts = (input: DrawSceneInput) => modelPageSceneParts(drawingModel(input));

const legendSource = (): DiagramSource => ({
  schemaVersion: 1, id: "legend-treatments", title: "Legend", question: "Can readers distinguish the samples?",
  profile: "c4-reference-v1",
  nodes: [{ id: "a", label: "Module", kind: "component" }, { id: "b", label: "Library", kind: "library" }],
  layout: { mode: "explicit", positions: { a: { x: 80, y: 80 }, b: { x: 480, y: 80 } }, routing: "straight" },
  page: { legend: { mode: "declared", items: [
    { id: "module", label: "Module", sample: { node: "a" } },
    { id: "library", label: "Library", sample: { node: "b" } },
  ] } },
});
const collisions = (input: DrawSceneInput) => legendStyleDiagnostics(input).filter(
  (diagnostic) => diagnostic.code === "LEGEND_SAMPLE_COLLISION",
);
const sampleFor = (input: DrawSceneInput, id: string) => pageSceneParts(input).get(pageLegendElementId(input, id, "sample"))!.sample!;
const asAuto = (input: DrawSceneInput) => ({ ...input, page: { ...input.page!, legend: { mode: "auto" as const } } });

describe("legend sample treatments", () => {
  afterEach(() => vi.restoreAllMocks());

  it("reports all declared IDs, labels and owners in one row-ordered group without dropping rows", () => {
    const source = legendSource();
    source.page!.legend = { mode: "declared", items: [
      { id: "z", label: "First role", sample: { node: "b" } },
      { id: "a", label: "Second role", sample: { node: "a" } },
      { id: "m", label: "Renamed role", sample: { node: "a" } },
    ] };
    const input = toDrawing(source), diagnostics = collisions(input);
    expect(diagnostics.map((d) => d.ids)).toEqual([["z", "a", "m"]]);
    expect(diagnostics[0]).toMatchObject({ severity: "error", path: "/page/legend/items" });
    for (const text of ['"z"', '"a"', '"m"', "First role", "Second role", "Renamed role", "node:b", "node:a", "Merge", "source"])
      expect(diagnostics[0].message).toContain(text);
    expect(resolvedLegend(input)!.items).toHaveLength(3);
    expect(buildScene(input).diagnostics).toEqual(expect.arrayContaining(diagnostics));
    expect(sampleFor(input, "z")).toEqual(sampleFor(input, "a"));

    source.nodes[1].size = "wide";
    source.layout = { mode: "explicit", routing: "straight", positions: { a: { x: -800, y: 400 }, b: { x: 40, y: 1200 } } };
    expect(collisions(toDrawing(source))).toEqual(diagnostics);
  });

  it("returns one collision with all 129 IDs for the original low-level F-001 boundary", () => {
    const input = toDrawing(legendSource());
    const items = Array.from({ length: 129 }, (_, i) => ({
      id: `row-${i}`, label: `Role ${i}`, sample: { node: "a" },
    }));
    input.page!.legend = { mode: "declared", items };
    // The authoring source caps rows at 128; this is an admitted low-level DrawSceneInput.
    const expectedIds = items.map((item) => item.id), diagnostics = legendStyleDiagnostics(input);
    expect(diagnostics).toHaveLength(1);
    expect(diagnostics[0]).toMatchObject({ code: "LEGEND_SAMPLE_COLLISION", ids: expectedIds });
    for (const item of items) {
      expect(diagnostics[0].message).toContain(JSON.stringify(item.id));
      expect(diagnostics[0].message).toContain(JSON.stringify(item.label));
    }
    expect(diagnostics[0].message.match(/node:a/g)).toHaveLength(129);
    expect(buildScene(input).diagnostics).toEqual(diagnostics);
  });

  it("orders several collision groups by their first rows, even when another group fills first", () => {
    const source = legendSource();
    source.nodes.push({ id: "c", label: "Outside", kind: "external" });
    source.layout = { mode: "explicit", positions: { a: { x: 0, y: 0 }, b: { x: 400, y: 0 }, c: { x: 800, y: 0 } } };
    source.relations = [{ id: "call", from: "a", to: "b" }];
    source.page!.legend = { mode: "declared", items: [
      { id: "z", label: "First component", sample: { node: "a" } },
      { id: "x", label: "First outside", sample: { node: "c" } },
      { id: "y", label: "Second outside", sample: { node: "c" } },
      { id: "m", label: "Library", sample: { node: "b" } },
      { id: "r", label: "First relation", sample: { relation: "call" } },
      { id: "a", label: "Third component", sample: { node: "a" } },
      { id: "s", label: "Second relation", sample: { relation: "call" } },
    ] };
    expect(collisions(toDrawing(source)).map((diagnostic) => diagnostic.ids)).toEqual([
      ["z", "m", "a"], ["x", "y"], ["r", "s"],
    ]);
  });

  // Failed charges leave the balance unchanged; logarithmic probes consume it without a large loop.
  const consumeRemainingComparisons = (budget: resources.WorkBudget) => {
    let remaining = 0;
    for (let count = 2 ** Math.floor(Math.log2(resources.DRAW_RESOURCE_LIMITS.comparisons)); count >= 1; count /= 2) {
      try {
        budget.charge("comparisons", count, "/test/remaining");
        remaining += count;
      } catch (error) {
        if (!(error instanceof resources.LayoutResourceError)) throw error;
      }
    }
    return remaining;
  };

  it("indexes thousands of used owners and charges linear work to a fresh budget on every direct call", () => {
    const factory = vi.spyOn(resources, "createWorkBudget"), work: number[] = [];
    for (const count of [2000, 4000]) {
      const input = toDrawing(legendSource());
      input.edges = Array.from({ length: count }, (_, i) => ({
        id: `edge-${i}`, from: "a", to: "b", label: "", kind: "flow", status: "current", displayText: "", authoredText: "",
      }));
      const model = drawingModel(input);
      // Any repeated owner scan fails, including the coverage and auto paths.
      for (const owners of [model.nodes, model.edges, model.layout.areas ?? []])
        vi.spyOn(owners, "find").mockImplementation(() => { throw new Error("Owner lookup must use its index"); });
      const before = factory.mock.calls.length;
      const diagnostics = modelLegendStyleDiagnostics(model);
      expect(factory.mock.calls).toHaveLength(before + 1);
      const budget = factory.mock.results.at(-1)!.value as resources.WorkBudget;
      const charged = resources.DRAW_RESOURCE_LIMITS.comparisons - consumeRemainingComparisons(budget);
      const ownersAndRows = model.nodes.length + model.edges.length + 2;
      expect(charged).toBeGreaterThanOrEqual(ownersAndRows * 2);
      expect(charged).toBeLessThanOrEqual(ownersAndRows * 3);
      work.push(charged);
      expect(diagnostics.map((d) => d.code)).toEqual(["LEGEND_SAMPLE_COLLISION", "LEGEND_STYLE_MISSING"]);
      expect(diagnostics[0].ids).toEqual(["module", "library"]);
      expect(modelResolvedLegend({ ...model, page: { ...model.page, legend: { mode: "auto" } } })!.items).toHaveLength(2);
      // Spending the prior call's budget must not affect the next direct invocation.
      expect(modelLegendStyleDiagnostics(model)).toEqual(diagnostics);
      expect(factory.mock.results.at(-1)!.value).not.toBe(budget);
    }
    expect(work[1]).toBeGreaterThan(work[0] * 1.9);
    expect(work[1]).toBeLessThanOrEqual(work[0] * 2);
  });

  it("spends the build's remaining budget at the legend boundary rather than replacing it", () => {
    const createLayer = pagePresentation.createPageLayer;
    const diagnosticCall = vi.spyOn(pagePresentation, "legendStyleDiagnostics");
    let buildBudget: resources.WorkBudget | undefined;
    vi.spyOn(pagePresentation, "createPageLayer").mockImplementation((model, layout, internal) => {
      const layer = createLayer(model, layout, internal);
      buildBudget = (internal as unknown as { budget: resources.WorkBudget }).budget;
      consumeRemainingComparisons(buildBudget);
      return layer;
    });
    expect(() => buildScene(toDrawing(legendSource()))).toThrow(expect.objectContaining({
      code: "LAYOUT_RESOURCE_LIMIT",
      diagnostics: [expect.objectContaining({ code: "LAYOUT_RESOURCE_LIMIT", path: "/page/legend/items" })],
    }));
    expect(diagnosticCall).toHaveBeenCalledWith(expect.anything(), { budget: buildBudget });
  });

  it("rejects forged budget authority before inspecting the legend", () => {
    const budget = resources.createWorkBudget();
    const model = { get page() { throw new Error("Must reject authority before reading the model"); } };
    for (const forged of [{ ...budget }, new Proxy(budget, {})])
      expect(() => (modelLegendStyleDiagnostics as any)(model, { budget: forged })).toThrow(TypeError);
  });

  it("guards synthetic collision groups at the diagnostic limit before reading diagnostic content", async () => {
    // Exercise the internal helper without adding it to the exported pageGeometry namespace.
    // These synthetic treatment keys are deliberately not an admissible DrawSceneInput.
    const source = await readFile(new URL("../../src/presentation/page.ts", import.meta.url), "utf8");
    const { transpileModule, ScriptTarget } = await import("typescript");
    const helper = source.match(/function groupLegendItems\([\s\S]*?\n\}/)![0];
    const { outputText: implementation } = transpileModule(helper, {
      compilerOptions: { target: ScriptTarget.ES2022 },
    });
    const group = runInNewContext(`${implementation}; groupLegendItems`, {
      DRAW_RESOURCE_LIMITS: resources.DRAW_RESOURCE_LIMITS,
      resourceLimit: resources.resourceLimit, legendPath: "/page/legend/items",
    });
    const synthetic = (count: number) => {
      let contentReads = 0;
      const items = Array.from({ length: count * 2 }, (_, i) => ({
        id: `row-${i}`,
        get label() { contentReads++; throw new Error("Diagnostics must not be created before the guard"); },
        get sample() { contentReads++; throw new Error("Diagnostics must not be created before the guard"); },
      }));
      return { items, keys: items.map((_, i) => `synthetic-${Math.floor(i / 2)}`), reads: () => contentReads };
    };
    const limit = resources.DRAW_RESOURCE_LIMITS.diagnostics;
    for (const [count, extra] of [[limit, 0], [limit - 1, 1]]) {
      const input = synthetic(count);
      expect(group(input.items, input.keys, extra, resources.createWorkBudget())).toHaveLength(count);
      expect(input.reads()).toBe(0);
    }
    for (const [count, extra] of [[limit + 1, 0], [limit, 1]]) {
      const input = synthetic(count);
      expect(() => group(input.items, input.keys, extra, resources.createWorkBudget())).toThrow(
        expect.objectContaining({ code: "LAYOUT_RESOURCE_LIMIT", diagnostics: [expect.objectContaining({ path: "/page/legend/items" })] }),
      );
      expect(input.reads()).toBe(0);
    }
  });

  it("covers equal semantic roles with one row and still warns about a genuinely missing treatment", () => {
    const source = legendSource();
    source.nodes.push({ id: "c", label: "External system", kind: "external" },
      { id: "d", label: "External container", kind: "container", external: true });
    source.layout = { mode: "explicit", positions: Object.fromEntries(source.nodes.map((node, i) => [node.id, { x: i * 400, y: 80 }])) };
    source.page!.legend = { mode: "declared", items: [
      { id: "shared", label: "Module or library", sample: { node: "a" } },
      { id: "external", label: "External participant", sample: { node: "d" } },
    ] };
    const input = toDrawing(source);
    expect(legendStyleDiagnostics(input)).toEqual([]);
    input.page!.legend = { mode: "declared", items: [input.page!.legend.items[0]] };
    expect(legendStyleDiagnostics(input)).toMatchObject([
      { code: "LEGEND_STYLE_MISSING", severity: "warning", ids: ["node:c"] },
    ]);
    expect(resolvedLegend(asAuto(input))!.items).toHaveLength(2);
    expect(legendStyleDiagnostics(asAuto(input))).toEqual([]);
  });

  it("deduplicates area samples and reports their owners", () => {
    const source = legendSource();
    source.areas = [
      { id: "one", title: "One", nodes: ["a"], style: "dashed" },
      { id: "two", title: "Two", nodes: ["b"], style: "dashed" },
    ];
    source.page!.legend = { mode: "declared", items: [
      { id: "node", label: "Card", sample: { node: "a" } },
      { id: "first", label: "Outline", sample: { area: "one" } },
      { id: "second", label: "Tinted", sample: { area: "two" } },
    ] };
    const input = toDrawing(source);
    expect(collisions(input).map((d) => d.ids)).toEqual([["first", "second"]]);
    expect(collisions(input)[0].message).toContain("area:one");
    expect(collisions(input)[0].message).toContain("area:two");
    expect(legendStyleDiagnostics(input).some((d) => d.code === "LEGEND_STYLE_MISSING")).toBe(false);
    expect(resolvedLegend(asAuto(input))!.items).toHaveLength(2);
  });

  // Style-owner substitutions exercise properties that today's fixed palette cannot author independently.
  it.each([
    ["shape", { type: "ellipse" }], ["stroke", { strokeColor: "#123456" }],
    ["fill", { backgroundColor: "#abcdef" }], ["width", { strokeWidth: 3 }],
    ["dash", { strokeStyle: "dashed" }], ["fill style", { fillStyle: "hachure" }],
    ["opacity", { opacity: 50 }], ["roughness", { roughness: 1 }],
    ["outline", { roundness: { type: 3, value: 2 } }], ["canonical size", { width: 40 }],
  ])("distinguishes a changed drawn %s in comparison, coverage and auto", (_name, changes) => {
    const original = nativePresentation.nativeNodeStyle;
    vi.spyOn(nativePresentation, "nativeNodeStyle").mockImplementation((node, options) => ({
      ...original(node, options), ...(node.id === "b" ? changes : {}),
    }));
    const input = toDrawing(legendSource());
    expect(sampleFor(input, "module")).not.toEqual(sampleFor(input, "library"));
    expect(collisions(input)).toEqual([]);
    expect(resolvedLegend(asAuto(input))!.items).toHaveLength(2);
    input.page!.legend = { mode: "declared", items: [input.page!.legend.items[0]] };
    expect(legendStyleDiagnostics(input).map((d) => d.code)).toEqual(["LEGEND_STYLE_MISSING"]);
  });

  it("normalizes equivalent colors, saturated radii, optional endings and invisible fill differences", () => {
    const original = nativePresentation.nativeNodeStyle;
    vi.spyOn(nativePresentation, "nativeNodeStyle").mockImplementation((node, options) => ({
      ...original(node, options), backgroundColor: "transparent",
      ...(node.id === "b" ? {
        strokeColor: "#6c8eb6", fillStyle: "hachure", endArrowhead: "triangle",
        roundness: { value: 32, type: 3 },
      } : { startArrowhead: null }),
    }));
    const input = toDrawing(legendSource());
    expect(collisions(input)).toHaveLength(1);
    expect(resolvedLegend(asAuto(input))!.items).toHaveLength(1);
    input.page!.legend = { mode: "declared", items: [input.page!.legend.items[0]] };
    expect(legendStyleDiagnostics(input)).toEqual([]);
  });

  it.each([
    [{ strokeColor: "#aabbcc" }, { strokeColor: "#abc" }],
    [{ strokeColor: "transparent" }, { strokeColor: "transparent", strokeWidth: 9, strokeStyle: "dotted" }],
    [{ opacity: 0 }, { opacity: 0, backgroundColor: "#123456", roundness: null }],
  ])("ignores equivalent or invisible paint differences", (left, right) => {
    const original = nativePresentation.nativeNodeStyle;
    vi.spyOn(nativePresentation, "nativeNodeStyle").mockImplementation((node, options) => ({
      ...original(node, options), ...(node.id === "a" ? left : right),
    }));
    const input = toDrawing(legendSource());
    expect(collisions(input)).toHaveLength(1);
    expect(resolvedLegend(asAuto(input))!.items).toHaveLength(1);
    input.page!.legend = { mode: "declared", items: [input.page!.legend.items[0]] };
    expect(legendStyleDiagnostics(input)).toEqual([]);
  });

  it("merges routing choices with the same drawn sample contour", () => {
    const source = legendSource();
    source.relations = (["straight", "orthogonal", "rounded"] as const).map((shape) => ({ id: shape, shape, from: "a", to: "b" }));
    source.page!.legend = { mode: "declared", items: source.relations.map((r) => ({ id: r.id, label: r.id, sample: { relation: r.id } })) };
    const input = toDrawing(source);
    expect(collisions(input).map((d) => d.ids)).toEqual([
      ["straight", "orthogonal", "rounded"],
    ]);
    expect(resolvedLegend(asAuto(input))!.items.filter((item) => item.sample.relation)).toHaveLength(1);
  });

  it("distinguishes relation dash, color and canonical contour, while route placement is immaterial", () => {
    const source = legendSource();
    source.relations = [
      { id: "call", from: "a", to: "b", kind: "call", shape: "straight" },
      { id: "data", from: "b", to: "a", kind: "data", shape: "straight" },
      { id: "dash", from: "a", to: "b", line: "dashed", shape: "straight" },
      { id: "color", from: "a", to: "b", colour: "api", shape: "straight" },
      { id: "curve", from: "a", to: "b", shape: "curved" },
    ];
    source.page!.legend = { mode: "declared", items: [
      { id: "card", label: "Card", sample: { node: "a" } },
      ...source.relations.map((r) => ({ id: r.id, label: r.id, sample: { relation: r.id } })),
    ] };
    const input = toDrawing(source);
    expect(collisions(input).map((d) => d.ids)).toEqual([["call", "data"]]);
    expect(collisions(input)[0].message).toContain("relation:call");
    expect(collisions(input)[0].message).toContain("relation:data");
    expect(resolvedLegend(asAuto(input))!.items).toHaveLength(5);
    input.page!.legend.items = input.page!.legend.items.filter((item) => item.id !== "data");
    expect(legendStyleDiagnostics(input)).toEqual([]);
  });

  it.each(["startArrowhead", "endArrowhead"])("compares the drawn %s", (ending) => {
    const source = legendSource();
    source.relations = [{ id: "one", from: "a", to: "b" }, { id: "two", from: "b", to: "a" }];
    source.page!.legend = { mode: "declared", items: source.relations.map((r) => ({ id: r.id, label: r.id, sample: { relation: r.id } })) };
    const original = nativePresentation.nativeEdgeStyle;
    vi.spyOn(nativePresentation, "nativeEdgeStyle").mockImplementation((edge, model) => ({
      ...original(edge, model), ...(edge.id === "two" ? { [ending]: "diamond" } : {}),
    }));
    const input = toDrawing(source);
    expect(collisions(input)).toEqual([]);
    expect(resolvedLegend(asAuto(input))!.items.filter((item) => item.sample.relation)).toHaveLength(2);
  });

  it("preserves disabled and empty declared legend behavior", () => {
    const source = legendSource();
    source.page!.legend = false;
    expect(resolvedLegend(toDrawing(source))).toBeNull();
    expect(legendStyleDiagnostics(toDrawing(source))).toEqual([]);
    source.page!.legend = { mode: "declared", items: [] };
    const input = toDrawing(source);
    expect(resolvedLegend(input)!.items).toEqual([]);
    expect(legendStyleDiagnostics(input)).toMatchObject([{ code: "LEGEND_STYLE_MISSING", severity: "warning" }]);
    expect(collisions(input)).toEqual([]);
  });

  it.each(["c4-reference-v1", "editorial-v1", "editorial-v2"] as const)(
    "matches current/proposed/unknown card and store-body dashes in %s and protects samples",
    (profile) => {
      const source = legendSource();
      source.profile = profile;
      if (profile !== "c4-reference-v1") source.accent = "component-current";
      source.nodes = (["component", "store"] as const).flatMap((kind) =>
        (["current", "proposed", "unknown"] as const).map((status) => ({ id: `${kind}-${status}`, label: status, kind, status })),
      );
      source.layout = { mode: "explicit", positions: Object.fromEntries(source.nodes.map((node, i) => [node.id, { x: i * 400, y: 80 }])) };
      source.page!.legend = { mode: "declared", items: source.nodes.map((node) => ({ id: node.id, label: node.id, sample: { node: node.id } })) };
      const input = toDrawing(source), current = snapshot(buildScene(input));
      const reports = () => {
        const diagnostics: string[] = [];
        modelInspectPageScene(drawingModel(input), current.elements, (code: string) => diagnostics.push(code));
        return diagnostics;
      };
      expect(legendStyleDiagnostics(input)).toEqual([]);
      expect(reports()).toEqual([]);
      for (const node of source.nodes) {
        const dash = { current: "solid", proposed: "dashed", unknown: "dotted" }[node.status!];
        const sample = current.elements.find((e) => e.id === pageLegendElementId(input, node.id, "sample"))!;
        const owners = current.elements.filter((e) => ["shape", "card-outline", "card-cap"].some((role) => e.id === `lm:node:${node.id}:${role}`));
        expect(owners.length).toBe(profile === "c4-reference-v1" && node.kind === "store" ? 3 : 1);
        expect(sample.strokeStyle).toBe(dash);
        for (const owner of owners) expect(owner.strokeStyle).toBe(dash);
        for (const changed of ["solid", "dashed", "dotted"].filter((value) => value !== dash)) {
          sample.strokeStyle = changed;
          expect(reports()).toContain("LEGEND_SAMPLE_CHANGED");
        }
        sample.strokeStyle = dash;
      }
      const automatic = resolvedLegend(asAuto(input))!;
      expect(automatic.items).toHaveLength(6);
      expect(automatic.items.map((item) => sampleFor(asAuto(input), item.id).strokeStyle).sort()).toEqual(
        ["dashed", "dashed", "dotted", "dotted", "solid", "solid"],
      );
    },
  );

  it("retains curved relation sample protection for paint, visibility, endings, direction and geometry", async () => {
    const source = legendSource();
    source.relations = [{ id: "curve", from: "a", to: "b", shape: "curved" }];
    source.page!.legend = { mode: "declared", items: [
      { id: "card", label: "Card", sample: { node: "a" } },
      { id: "curve", label: "Curve", sample: { relation: "curve" } },
    ] };
    const { createLayoutRuntime } = await import("../../src/graph-layout/engines-node.js");
    const input = toDrawing(source), fresh = snapshot(buildScene(input, { runtime: await createLayoutRuntime() }));
    expect(inspectPresentation(input, fresh).valid).toBe(true);
    for (const change of [
      { strokeColor: "#123456" }, { opacity: 0 }, { endArrowhead: null }, { startArrowhead: "triangle" },
      { points: [[42, 0], [21, 10], [0, 0]] }, { points: [[0, 0], [21, -10], [42, 0]] },
      { roundness: null }, { angle: 0.5 }, { width: 84 }, { isDeleted: true },
    ]) {
      const changed = structuredClone(fresh);
      Object.assign(changed.elements.find((e) => e.id === pageLegendElementId(input, "curve", "sample"))!, change);
      const report = inspectPresentation(input, changed);
      expect(report.valid, JSON.stringify(change)).toBe(false);
      expect(report.diagnostics.some((d) => ["LEGEND_SAMPLE_CHANGED", "MISSING_PAGE_PART"].includes(d.code))).toBe(true);
    }
  });

  it("validates wrapped page notes with overflowing trailing or repeated spaces without PAGE_TEXT_CHANGED", () => {
    const trailingSpaces = `${Array(5).fill("Check").join(" ")}            `;
    const multiParagraph = `${trailingSpaces}\n      Check      status`;
    for (const [id, text, expectedPrefix] of [
      ["trailing", trailingSpaces, Array(5).fill("Check").join(" ")],
      ["multi", multiParagraph, `${Array(5).fill("Check").join(" ")}\n`],
    ] as const) {
      const input = toDrawing(
        lowerSource(
          {
            notes: [{ id, text, below: "target" }],
          },
          "explicit",
        ),
      );
      const built = snapshot(buildScene(input));
      const report = inspectPresentation(input, built);
      expect(report.diagnostics.filter((d) => d.code === "PAGE_TEXT_CHANGED")).toEqual([]);
      expect(report.valid).toBe(true);

      const noteEl = built.elements.find((e) => e.id === pageNoteElementId(input, id))!;
      expect(noteEl.originalText).toBe(text);
      expect(String(noteEl.text).startsWith(expectedPrefix)).toBe(true);
      expect(String(noteEl.text)).not.toBe(text);

      const tampered = structuredClone(built);
      const edited = tampered.elements.find((e) => e.id === pageNoteElementId(input, id))!;
      edited.text = String(edited.text).replace("Check", "Chack");
      expect(inspectPresentation(input, tampered).diagnostics.some((d) => d.code === "PAGE_TEXT_CHANGED")).toBe(true);
    }

    // Moving a soft wrap from paragraph 2 onto the paragraph boundary (or into its
    // leading indentation) inserts a blank line at the exact same height and must
    // still be rejected as PAGE_TEXT_CHANGED.
    for (const [id, twoParagraphs, indent] of [
      ["blank-line", `First paragraph\n${Array(6).fill("Check").join(" ")}`, ""],
      ["indented-blank-line", `First paragraph\n  ${Array(6).fill("Check").join(" ")}`, " "],
    ] as const) {
      const blankLineInput = toDrawing(
        lowerSource({ notes: [{ id, text: twoParagraphs, below: "target" }] }, "explicit"),
      );
      const blankLineBuilt = snapshot(buildScene(blankLineInput));
      expect(inspectPresentation(blankLineInput, blankLineBuilt).valid).toBe(true);
      const movedWrap = structuredClone(blankLineBuilt);
      const movedEl = movedWrap.elements.find((e) => e.id === pageNoteElementId(blankLineInput, id))!;
      const [para1, ...para2Lines] = String(movedEl.text).split("\n");
      expect(para2Lines.length).toBe(2);
      movedEl.text = `${para1}\n${indent}\n${para2Lines.join(" ").trimStart()}`;
      expect(inspectPresentation(blankLineInput, movedWrap).diagnostics.some((d) => d.code === "PAGE_TEXT_CHANGED")).toBe(true);
    }
  });
});
