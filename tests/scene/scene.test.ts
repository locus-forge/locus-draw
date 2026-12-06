import { contextualCardTemplate, currentCardTemplate, savedCardTemplate } from "../../src/presentation/cards/template.js";
import { describe, it, expect } from "vitest";
import { toDrawing } from "../../src/source/index.js";
import { buildScene, handwrittenElement } from "../../src/scene/index.js";
import {
  inspectPresentation,
  reconcilePresentation,
  measureRoute,
} from "../../src/geometry/index.js";
import type { DiagramSource } from "../../src/source/types.js";
import type {
  DrawSceneBuild,
  PresentationSnapshot,
  PresentationReconciliation,
} from "../../src/scene/types.js";

const source: DiagramSource = {
  schemaVersion: 1,
  id: "parcel",
  title: "Parcel dispatch",
  question: "Who receives the parcel?",
  profile: "c4-reference-v1",
  nodes: [
    { id: "sender", label: "Sender" },
    { id: "receiver", label: "Receiver" },
  ],
  relations: [
    {
      id: "dispatch",
      from: "sender",
      to: "receiver",
      label: "sends",
      ports: { from: { side: "right" }, to: { side: "left" } },
    },
  ],
  layout: {
    mode: "explicit",
    positions: { sender: { x: 80, y: 80 }, receiver: { x: 800, y: 80 } },
  },
  page: { legend: false },
};
/** Pure conversion double; official conversion and restore are exercised by the installed CLI test. */
function snapshot(build: DrawSceneBuild): PresentationSnapshot {
  return {
    geometry: structuredClone(build.geometry),
    elements: build.elements.map((element) => {
      const { start, end, ...rest } = element as any;
      return {
        angle: 0,
        isDeleted: false,
        groupIds: [],
        boundElements: [],
        ...rest,
        ...(start
          ? {
              startBinding: { elementId: start.id, focus: 0, gap: 0 },
              endBinding: { elementId: end.id, focus: 0, gap: 0 },
            }
          : {}),
      };
    }),
  };
}
function apply(
  current: PresentationSnapshot,
  result: PresentationReconciliation,
): PresentationSnapshot {
  const patches = new Map(
    result.patches.map((patch) => [patch.elementId, patch.changes]),
  );
  return {
    elements: current.elements.map((element) => ({
      ...element,
      ...patches.get(element.id),
    })),
    geometry: result.geometry,
  };
}
describe("shared scene and neutral presentation geometry", () => {
  it("builds and reconciles a title-only page without a subtitle part or gap", () => {
    const { question: _question, ...titleOnly } = source;
    const input = toDrawing(titleOnly), built = buildScene(input);
    expect(Object.hasOwn(input, 'description')).toBe(false);
    expect(Object.hasOwn(input.page!, 'question')).toBe(false);
    expect(built.parts.some(part => part.role === 'question')).toBe(false);
    const title = built.elements.find(element => element.id.endsWith(':role:title'))!;
    const nodes = built.parts.filter(part => part.kind === 'node' && part.role === 'shape')
      .map(part => built.elements.find(element => element.id === part.elementId)!);
    expect(title.y + title.height).toBeCloseTo(Math.min(...nodes.map(node => node.y)) - 32);
    expect(inspectPresentation(input, snapshot(built)).valid).toBe(true);
    expect(reconcilePresentation(input, snapshot(built), snapshot(built)).status).toBe('unchanged');
  });

  it("builds from validated source without document metadata, browser globals or runtime for complete authored routes", () => {
    const before = structuredClone(source),
      input = toDrawing(source),
      first = buildScene(input),
      second = buildScene(input);
    expect(source).toEqual(before);
    expect(first).toEqual(second);
    expect(JSON.stringify(first)).not.toMatch(
      /locusMap|schemaVersion|evidence/,
    );
    expect(
      first.parts.find(
        (part) => part.subjectId === "dispatch" && part.role === "arrow",
      )?.elementId,
    ).toBe("lm:edge:dispatch:arrow");
    expect(
      first.parts.filter(
        (part) => part.kind === "node" && part.role === "shape",
      ),
    ).toHaveLength(2);
    expect(inspectPresentation(input, snapshot(first)).valid).toBe(true);
    expect(() => buildScene({ ...input, profile: "unknown" } as any)).toThrow(
      /Invalid drawing/,
    );
    expect(() => buildScene({ ...input, schemaVersion: 2 } as any)).toThrow(
      /Invalid drawing/,
    );
  });
  it("returns a changed anchor and mask for a direct label move without mutating either snapshot", () => {
    const input = toDrawing(source),
      previous = snapshot(buildScene(input)),
      current = structuredClone(previous);
    const label = current.elements.find(
      (element) => element.id === "lm:edge:dispatch:label",
    )!;
    label.x += 24;
    const frozen = structuredClone(current),
      result = reconcilePresentation(input, previous, current);
    expect(result.status).toBe("repaired");
    expect(current).toEqual(frozen);
    expect(result.geometry.labelAnchors["lm:edge:dispatch:arrow"]).not.toEqual(
      previous.geometry.labelAnchors["lm:edge:dispatch:arrow"],
    );
    expect(
      result.patches.some(
        (patch) => patch.elementId === "lm:edge:dispatch:label-mask",
      ),
    ).toBe(true);
    const repaired = apply(current, result);
    expect(inspectPresentation(input, repaired).valid).toBe(true);
    expect(reconcilePresentation(input, repaired, repaired).status).toBe(
      "unchanged",
    );
  });
  it("refuses malformed metadata, reversed direction and forged protected anchors", () => {
    const input = toDrawing(source),
      previous = snapshot(buildScene(input));
    const metadata = structuredClone(previous);
    (metadata.geometry.labelAnchors["lm:edge:dispatch:arrow"] as any).at = 1.3;
    expect(reconcilePresentation(input, previous, metadata)).toMatchObject({
      status: "refused",
      patches: [],
      geometry: metadata.geometry,
    });
    const reversed = structuredClone(previous),
      arrow = reversed.elements.find(
        (element) => element.id === "lm:edge:dispatch:arrow",
      )!;
    arrow.points = [...arrow.points!].reverse();
    expect(reconcilePresentation(input, previous, reversed).status).toBe(
      "refused",
    );
    const forged = structuredClone(previous);
    (
      forged.geometry.parts.find((part) => part.protectedAnchorId) as any
    ).protectedAnchorId = "lm:node:sender:shape";
    const result = inspectPresentation(input, forged);
    expect(result.valid).toBe(false);
    expect(result.saveGeometry).toBeUndefined();
  });
  it("measures painted path length, interpolation and crossings through one neutral route", () => {
    const route = measureRoute({
      x: 10,
      y: 20,
      points: [
        [0, 0],
        [100, 0],
        [100, 100],
      ],
    });
    expect(route.length).toBe(200);
    expect(route.start).toEqual([10, 20]);
    expect(route.end).toEqual([110, 120]);
    expect(route.pointAt(0.75)).toEqual([110, 70]);
    expect(
      route.intersectsBox({ left: 100, top: 60, right: 120, bottom: 80 }),
    ).toBe(true);
    expect(route.distanceToBox({ x: 130, y: 60, width: 20, height: 20 })).toBe(
      20,
    );
  });
});

it("moves an automatic below-note with its card and returns portable whole-group offsets and explicit removal", async () => {
  const { createLayoutRuntime } = await import(
    "../../src/graph-layout/engines-node.js"
  );
  const input = toDrawing({
    schemaVersion: 1,
    id: "note-example",
    title: "Dispatch",
    question: "What is prepared?",
    profile: "c4-reference-v1",
    nodes: [{ id: "parcel", label: "Parcel" }],
    layout: { mode: "auto" },
    page: {
      legend: false,
      notes: [{ id: "status", text: "Prepared for dispatch", below: "parcel" }],
    },
  });
  const previous = snapshot(
    buildScene(input, { runtime: await createLayoutRuntime() }),
  );
  const moved = structuredClone(previous);
  for (const element of moved.elements)
    if (
      element.groupIds instanceof Array &&
      element.groupIds.includes("lm:node-group:parcel")
    )
      element.x += 80;
  const repair = reconcilePresentation(input, previous, moved);
  expect(repair.status).toBe("repaired");
  const noteId = "lm:page:note-example:note:status";
  expect(repair.geometry.groupGeometry[noteId]).not.toEqual(
    previous.geometry.groupGeometry[noteId],
  );
  const attached = apply(moved, repair);
  expect(inspectPresentation(input, attached).valid).toBe(true);
  const translated = structuredClone(attached);
  for (const element of translated.elements)
    if (
      element.groupIds instanceof Array &&
      element.groupIds.includes("lm:page:note-example:group")
    )
      element.x += 700;
  const saved = inspectPresentation(input, translated, { baseline: attached });
  expect(saved.valid).toBe(true);
  expect(saved.saveGeometry?.noteGroupOffsets.status).not.toBeNull();
  const offset = saved.saveGeometry!.noteGroupOffsets.status!;
  const persisted = {
    ...input,
    page: {
      ...input.page!,
      notes: input.page!.notes.map((note) => ({
        ...note,
        groupOffset: offset,
      })),
    },
  };
  expect(
    inspectPresentation(persisted, translated, {
      persistedGroups: saved.saveGeometry?.protectedGroups,
    }).valid,
  ).toBe(true);
  const movedAgain = structuredClone(translated);
  for (const element of movedAgain.elements)
    if (
      element.groupIds instanceof Array &&
      element.groupIds.includes("lm:node-group:parcel")
    )
      element.x += 40;
  const attachedAgain = apply(
    movedAgain,
    reconcilePresentation(persisted, translated, movedAgain),
  );
  const next = inspectPresentation(persisted, attachedAgain);
  expect(next.valid).toBe(true);
  expect(next.saveGeometry?.noteGroupOffsets.status).toBeNull();
});

it("opts C4 card faces and cylinder samples into their original hachure paint", () => {
  const data = structuredClone(source);
  data.nodes[1].kind = "store";
  data.page = { legend: { mode: "declared", items: [
    { id: "actor", label: "Sender", sample: { node: "sender" } },
    { id: "record", label: "Record", sample: { node: "receiver" } },
  ] } };
  const input = toDrawing(data);
  const solid = buildScene(input, { style: "handwritten" });
  const hatched = buildScene(input, { style: "handwritten", handwrittenCardFill: "hachure" });
  const affected = new Set(["lm:node:sender:shape", "lm:node:receiver:card-outline", "lm:node:receiver:card-cap",
    "lm:page:parcel:legend:actor:sample", "lm:page:parcel:legend:record:sample", "lm:page:parcel:legend:record:sample-cap"]);
  expect(hatched.elements.filter(e => e.fillStyle === "hachure").map(e => e.id).sort()).toEqual([...affected].sort());
  expect(hatched.elements).toEqual(solid.elements.map(e => affected.has(e.id) ? handwrittenElement(e, true) : e));
  expect(hatched.geometry).toEqual(solid.geometry);
  expect(inspectPresentation(input, snapshot(hatched)).valid).toBe(true);
});

it("protects the ArchiMate template from explicit card hatching", () => {
  const input = toDrawing(source);
  input.template = "archimate-application-v1";
  for (const node of input.nodes) node.notation = { type: "application-component" };
  expect(buildScene(input, { style: "handwritten", handwrittenCardFill: "hachure" }))
    .toEqual(buildScene(input, { style: "handwritten" }));
});

it("admits handwritten text with unchanged card fills, arrows and protected label boxes", () => {
  const input = toDrawing(source);
  const original = buildScene(input);
  const styled = buildScene(input, { style: "handwritten" });
  const texts = styled.elements.filter(element => element.type === "text");
  expect(texts.length).toBeGreaterThan(2);
  expect(texts.every(element => element.fontFamily === 5)).toBe(true);
  expect(styled.elements.some(element => element.fillStyle === "hachure")).toBe(false);
  expect(styled.elements.filter(element => element.type === "arrow"))
    .toEqual(original.elements.filter(element => element.type === "arrow"));
  expect(inspectPresentation(input, snapshot(styled)).valid).toBe(true);
  const counterfeit = snapshot(styled);
  const label = counterfeit.elements.find(element => element.id === "lm:edge:dispatch:label")!;
  label.width! += 80;
  expect(inspectPresentation(input, counterfeit).valid).toBe(false);
  expect(buildScene(input, { style: "default" }).elements).toEqual(original.elements);
});

it("reserves the handwritten label width before placement and keeps the auto legend and its matching cards solid", () => {
  const data: DiagramSource = {
    ...source, page: { legend: { mode: "auto" } },
    relations: [{ ...source.relations[0]!, label: "Read this label" }],
  };
  const input = toDrawing(data), built = buildScene(input, {style: "handwritten"});
  const plain = buildScene(input);
  const labelWidth = (build: DrawSceneBuild) => build.elements.find(e => e.id === "lm:edge:dispatch:label")!.width;
  expect(labelWidth(built)).toBeGreaterThan(labelWidth(plain)!);
  expect(inspectPresentation(input, snapshot(built)).valid).toBe(true);
  const cards = built.elements.filter(e => e.id.endsWith(":shape") && e.id.startsWith("lm:node:"));
  expect(cards.every(e => e.fillStyle === "solid")).toBe(true);
  expect(built.elements.some(e => e.id.includes("legend") && e.type === "rectangle" && e.fillStyle === "solid")).toBe(true);
});

it("wraps handwritten card titles, page text and legend samples within the actual font allocation", () => {
  const data: DiagramSource = {
    ...source, title: "Track the status of a loan and read the title",
    nodes: [{...source.nodes[0]!, label: "Track the status of a loan"}, source.nodes[1]!],
    page: {legend: {mode: "declared", items: [{id: "wide", label: "TTTT TTTT TTTT TTTT TTTT", sample: {node: "sender"}}]}},
  };
  const input = toDrawing(data);
  const result = buildScene(input, {style: "handwritten"});
  const label = result.elements.find(e => e.id === "lm:node:sender:name")!;
  expect(String(label.text)).toContain("\n");
  expect(inspectPresentation(input, snapshot(result)).valid).toBe(true);
});

it("keeps the default card template available before the viewer has a model", () => {
  for (const template of [currentCardTemplate(), savedCardTemplate("c4-reference-v1")]) {
    expect(contextualCardTemplate(null, template)).toBe(template);
  }
});
