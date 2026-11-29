import { describe, expect, it } from "vitest";
import { toDrawing } from "../../src/source/index.js";
import { buildScene } from "../../src/scene/index.js";
import { createLayoutRuntime } from "../../src/graph-layout/engines-node.js";
import {
  anchoredLabelBox,
  inspectPresentation,
  reconcilePresentation,
  segmentEntersBox,
} from "../../src/geometry/index.js";
import type { DiagramSource } from "../../src/source/types.js";
import { hydrateSnapshot } from "../../src/scene/snapshot.js";
import { drawingModel } from "../../src/scene/input.js";
import { reconcileDiagramEndpoints } from "../../src/presentation/relationLabels.js";
import {
  createWorkBudget,
  DRAW_RESOURCE_LIMITS,
  LayoutResourceError,
} from "../../src/limits.js";
import { apply, moveNode, snapshot, worldPoints } from "./helpers.js";

const fixedPortSource: DiagramSource = {
  schemaVersion: 1,
  id: "fixed-port-move",
  title: "Fixed ports",
  question: "Do both declared endpoints stay attached?",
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
      label: "moves",
      ports: {
        from: { side: "right", at: 0.5 },
        to: { side: "left", at: 0.5 },
      },
    },
  ],
  layout: {
    mode: "explicit", routing: "orthogonal",
    positions: { source: { x: 80, y: 80 }, target: { x: 800, y: 80 } },
  },
  page: { legend: false },
};

const verticalPortSource: DiagramSource = {
  ...structuredClone(fixedPortSource),
  id: "fixed-port-arrowhead",
  relations: [{
    ...structuredClone(fixedPortSource.relations![0]),
    ports: {
      from: { side: "bottom", at: 0.5 },
      to: { side: "top", at: 0.5 },
    },
  }],
  layout: {
    mode: "explicit", routing: "orthogonal",
    positions: { source: { x: 80, y: 670 }, target: { x: 80, y: 980 } },
  },
};

const touchingPortSource: DiagramSource = {
  ...structuredClone(fixedPortSource),
  id: "touching-declared-ports",
  relations: [{
    ...structuredClone(fixedPortSource.relations![0]),
    label: "",
  }],
  layout: {
    mode: "explicit", routing: "orthogonal",
    positions: { source: { x: 80, y: 80 }, target: { x: 800, y: 100 } },
  },
};

const reversedVerticalPortSource: DiagramSource = {
  ...structuredClone(fixedPortSource),
  id: "reversed-vertical-ports",
  relations: [{
    ...structuredClone(fixedPortSource.relations![0]),
    label: "",
    ports: {
      from: { side: "top", at: 0.5 },
      to: { side: "bottom", at: 0.5 },
    },
  }],
  layout: {
    mode: "explicit", routing: "orthogonal",
    positions: { source: { x: 80, y: 300 }, target: { x: 80, y: 80 } },
  },
};

const seamSource = (fromPort: boolean): DiagramSource => ({
  ...structuredClone(fixedPortSource),
  id: `fixed-port-${fromPort ? "source" : "target"}-seam`,
  relations: [{
    id: "route",
    from: "source",
    to: "target",
    label: "",
    ports: {
      from: { side: "right", at: 0.5 },
      to: { side: "left", at: 0.5 },
    },
  }],
  layout: {
    mode: "explicit", routing: "orthogonal",
    positions: { source: { x: 80, y: 80 }, target: { x: 800, y: 300 } },
  },
});

function setWorldPoints(arrow: any, points: [number, number][]) {
  [arrow.x, arrow.y] = points[0];
  arrow.points = points.map(([x, y]) => [x - arrow.x, y - arrow.y]);
}

const legLength = (points: [number, number][], atEnd = false) => {
  const [left, right] = atEnd ? points.slice(-2) : points.slice(0, 2);
  return Math.hypot(right[0] - left[0], right[1] - left[1]);
};

function expectedPorts(current: ReturnType<typeof snapshot>) {
  const source = current.elements.find(
    (element) => element.id === "lm:node:source:shape",
  )!;
  const target = current.elements.find(
    (element) => element.id === "lm:node:target:shape",
  )!;
  return {
    source: [source.x + source.width! , source.y + source.height! / 2],
    target: [target.x, target.y + target.height! / 2],
  } as const;
}

describe("fixed-port card-move repair", () => {
  for (const [name, sourceMoves, targetMoves] of [
    ["source", true, false],
    ["target", false, true],
    ["both endpoints", true, true],
  ] as const) {
    it(`restores both declared ports after a genuine ${name} card move`, () => {
      const input = toDrawing(fixedPortSource),
        previous = snapshot(buildScene(input)),
        current = structuredClone(previous);
      if (sourceMoves) moveNode(current, "source", 80, 24);
      if (targetMoves) moveNode(current, "target", 80, 24);
      const arrow = current.elements.find(
        (element) => element.id === "lm:edge:route:arrow",
      )!;
      const points = worldPoints(arrow);
      if (sourceMoves) {
        points[0][0] += 80;
        points[0][1] += 24;
      } else points[0][1] += 11;
      if (targetMoves) {
        points.at(-1)![0] += 80;
        points.at(-1)![1] += 24;
      } else points.at(-1)![1] += 11;
      setWorldPoints(arrow, points);

      const result = reconcilePresentation(input, previous, current);
      expect(result.status).toBe("repaired");
      const repaired = apply(current, result),
        repairedArrow = repaired.elements.find(
          (element) => element.id === "lm:edge:route:arrow",
        )!;
      const repairedPoints = worldPoints(repairedArrow),
        ports = expectedPorts(repaired);
      expect(repairedPoints[0]).toEqual(ports.source);
      expect(repairedPoints.at(-1)).toEqual(ports.target);
      expect(legLength(repairedPoints)).toBeGreaterThanOrEqual(12 - 1e-6);
      expect(legLength(repairedPoints, true)).toBeGreaterThanOrEqual(12 - 1e-6);
      expect(inspectPresentation(input, repaired).valid).toBe(true);
    });
  }

  it("preserves a visible triangle after the observed near-port target repair", () => {
    const input = toDrawing(verticalPortSource),
      previous = snapshot(buildScene(input)),
      current = structuredClone(previous);
    moveNode(current, "target", 87.61509362597937, 0);
    const source = current.elements.find((element) => element.id === "lm:node:source:shape")!;
    const target = current.elements.find((element) => element.id === "lm:node:target:shape")!;
    const sourcePort: [number, number] = [source.x + source.width! / 2, source.y + source.height!];
    const targetPort: [number, number] = [target.x + target.width! / 2, target.y];
    const nearY = targetPort[1] - 0.3939192985791351;
    const incoming = current.elements.find((element) => element.id === "lm:edge:route:arrow")!;
    setWorldPoints(incoming, [sourcePort, [sourcePort[0], nearY], [targetPort[0], nearY]]);

    const result = reconcilePresentation(input, previous, current);
    expect(result.status).toBe("repaired");
    const repaired = apply(current, result), arrow = repaired.elements.find(
      (element) => element.id === "lm:edge:route:arrow",
    )!;
    const points = worldPoints(arrow), terminal = legLength(points, true);
    const markerAxisAt43Percent = Math.min(15, terminal / 2) * 0.43;
    expect(points[0]).toEqual(sourcePort);
    expect(points.at(-1)).toEqual(targetPort);
    expect(arrow.endArrowhead).toBe("triangle");
    expect(terminal).toBeGreaterThanOrEqual(12 - 1e-6);
    expect(markerAxisAt43Percent).toBeGreaterThanOrEqual(2.5);
    expect(inspectPresentation(input, repaired).valid).toBe(true);
  });

  for (const [name, movedNode, points] of [
    ["source", "source", [[299.6150936259794, 782], [299.6150936259794, 782.3939192985791],
      [212, 782.3939192985791], [212, 980]]],
    ["target", "target", [[212, 782], [212, 979.6060807014209],
      [299.6150936259794, 979.6060807014209], [299.6150936259794, 980]]],
  ] as const) {
    it(`improves an avoidably short exact ${name} approach`, () => {
      const input = toDrawing(verticalPortSource), previous = snapshot(buildScene(input)),
        current = structuredClone(previous);
      moveNode(current, movedNode, 87.61509362597937, 0);
      setWorldPoints(current.elements.find((element) => element.id === "lm:edge:route:arrow")!,
        points.map((point) => [...point] as [number, number]));

      const result = reconcilePresentation(input, previous, current);
      expect(result.status).toBe("repaired");
      const repaired = apply(current, result), output = worldPoints(repaired.elements.find(
        (element) => element.id === "lm:edge:route:arrow",
      )!);
      expect(legLength(output)).toBeGreaterThanOrEqual(12 - 1e-6);
      expect(legLength(output, true)).toBeGreaterThanOrEqual(12 - 1e-6);
      expect(inspectPresentation(input, repaired).valid).toBe(true);
    });
  }

  for (const [name, fromPort, movedNode, points] of [
    ["source", true, "source", [[424, 136], [524, 136], [424.4, 136], [424.4, 356], [800, 356]]],
    ["target", false, "target", [[344, 136], [879.6, 136], [879.6, 356], [780, 356], [880, 356]]],
  ] as const) {
    it(`validates the assembled ${name} approach after the final compaction seam`, () => {
      const input = toDrawing(seamSource(fromPort)), previous = snapshot(buildScene(input)),
        current = structuredClone(previous);
      moveNode(current, movedNode, 80, 0);
      setWorldPoints(current.elements.find((element) => element.id === "lm:edge:route:arrow")!,
        points.map((point) => [...point] as [number, number]));

      const result = reconcilePresentation(input, previous, current);
      expect(result.status).toBe("repaired");
      const repaired = apply(current, result), arrow = repaired.elements.find(
        (element) => element.id === "lm:edge:route:arrow",
      )!;
      const output = worldPoints(arrow);
      expect(legLength(output)).toBeGreaterThanOrEqual(12 - 1e-6);
      expect(legLength(output, true)).toBeGreaterThanOrEqual(12 - 1e-6);
      expect(inspectPresentation(input, repaired).valid).toBe(true);
    });
  }

  it("tries a later anchor when the first assembled route crosses the moved card", () => {
    const input = toDrawing(seamSource(true)), previous = snapshot(buildScene(input)),
      current = structuredClone(previous);
    moveNode(current, "source", 300, 100);
    setWorldPoints(current.elements.find((element) => element.id === "lm:edge:route:arrow")!,
      [[644, 236], [572, 136], [572, 356], [800, 356]]);

    const result = reconcilePresentation(input, previous, current);
    expect(result.status).toBe("repaired");
    const repaired = apply(current, result);
    const output = worldPoints(repaired.elements.find((element) => element.id === "lm:edge:route:arrow")!);
    expect(output[0]).toEqual([644, 236]);
    expect(output.at(-1)).toEqual([800, 356]);
    expect(legLength(output)).toBeGreaterThanOrEqual(12);
    expect(legLength(output, true)).toBeGreaterThanOrEqual(30);
    expect(output.slice(1).reduce((length, point, i) => length + Math.hypot(point[0]-output[i][0], point[1]-output[i][1]), 0)).toBeLessThanOrEqual(276);
    expect(inspectPresentation(input, repaired, { baseline: previous }).valid).toBe(true);
  });

  it("bridges reversed vertical ports when a two-point path has no splice anchor", () => {
    const input = toDrawing(reversedVerticalPortSource), previous = snapshot(buildScene(input)),
      current = structuredClone(previous);
    moveNode(current, "target", 420, 320);
    setWorldPoints(current.elements.find((element) => element.id === "lm:edge:route:arrow")!,
      [[212, 300], [212, 192]]);

    const result = reconcilePresentation(input, previous, current);
    expect(result.status).toBe("repaired");
    const repaired = apply(current, result), output = worldPoints(repaired.elements.find(
      (element) => element.id === "lm:edge:route:arrow",
    )!);
    expect(output[0]).toEqual([212, 300]);
    expect(output.at(-1)).toEqual([632, 512]);
    expect(legLength(output)).toBeGreaterThanOrEqual(12 - 1e-6);
    expect(legLength(output, true)).toBeGreaterThanOrEqual(12 - 1e-6);
    expect(inspectPresentation(input, repaired, { baseline: previous }).valid).toBe(true);
  });

  it("continues past a bridge that enters a stationary foreign card", () => {
    const source = structuredClone(reversedVerticalPortSource);
    source.nodes.push({ id: "blocker", label: "Blocker" });
    if (source.layout.mode !== "explicit") throw new Error("Expected explicit layout.");
    source.layout.positions.blocker = { x: -195, y: 330 };
    const input = toDrawing(source), previous = snapshot(buildScene(input)),
      current = structuredClone(previous);
    moveNode(current, "target", 420, 320);
    setWorldPoints(current.elements.find((element) => element.id === "lm:edge:route:arrow")!,
      [[212, 300], [212, 192]]);

    const result = reconcilePresentation(input, previous, current);
    expect(result.status).toBe("repaired");
    const repaired = apply(current, result), output = worldPoints(repaired.elements.find(
      (element) => element.id === "lm:edge:route:arrow",
    )!), blocker = repaired.elements.find((element) => element.id === "lm:node:blocker:shape")!;
    const blockerBounds = { left: blocker.x, top: blocker.y,
      right: blocker.x + blocker.width!, bottom: blocker.y + blocker.height! };
    expect(output.slice(1).some((point, index) =>
      segmentEntersBox([output[index], point], blockerBounds))).toBe(false);
    expect(inspectPresentation(input, repaired, { baseline: previous }).valid).toBe(true);
  });

  it("ignores its transient own label when choosing and reanchoring a bridge", () => {
    const source = structuredClone(reversedVerticalPortSource);
    source.relations![0].label = "moves";
    const input = toDrawing(source), previous = snapshot(buildScene(input)), arrowId = "lm:edge:route:arrow",
      labelId = "lm:edge:route:label", maskId = "lm:edge:route:label-mask";
    const arrow = previous.elements.find((element) => element.id === arrowId)!,
      label = previous.elements.find((element) => element.id === labelId)!,
      mask = previous.elements.find((element) => element.id === maskId)!,
      anchor = { at: 0.5, side: "below" as const, gap: 24 };
    previous.geometry.labelAnchors[arrowId] = anchor;
    const labelBox = anchoredLabelBox(worldPoints(arrow), label.width!, label.height!, anchor);
    Object.assign(label, labelBox);
    Object.assign(mask, { x: labelBox.x - 4, y: labelBox.y - 4,
      width: labelBox.width + 8, height: labelBox.height + 8 });
    expect(inspectPresentation(input, previous).valid).toBe(true);

    const repair = (displace: boolean) => {
      const current = structuredClone(previous);
      moveNode(current, "target", 420, 320);
      setWorldPoints(current.elements.find((element) => element.id === arrowId)!, [[212, 300], [212, 192]]);
      if (displace) for (const id of [labelId, maskId]) {
        const element = current.elements.find((candidate) => candidate.id === id)!;
        element.x += 2000;
        element.y += 2000;
      }
      const result = reconcilePresentation(input, previous, current);
      expect(result.status).toBe("repaired");
      const repaired = apply(current, result);
      expect(inspectPresentation(input, repaired, { baseline: previous }).valid).toBe(true);
      const repairedLabel = repaired.elements.find((element) => element.id === labelId)!;
      return { points: worldPoints(repaired.elements.find((element) => element.id === arrowId)!),
        label: [repairedLabel.x, repairedLabel.y, repairedLabel.width, repairedLabel.height] };
    };
    expect(repair(false)).toEqual(repair(true));
  });

  it("prefers a shorter clear route over an unnecessary return to the old source height", () => {
    const input = toDrawing(seamSource(true)), previous = snapshot(buildScene(input)),
      current = structuredClone(previous);
    moveNode(current, "source", 300, 100);


    const result = reconcilePresentation(input, previous, current);
    expect(result.status).toBe("repaired");
    const repaired = apply(current, result);
    expect(worldPoints(repaired.elements.find((element) => element.id === "lm:edge:route:arrow")!))
      .toEqual([[644, 236], [722, 236], [722, 356], [800, 356]]);
    expect(inspectPresentation(input, repaired, { baseline: previous }).valid).toBe(true);
  });

  it.each([true, false])("retains hand-shaped scene bends when ports are declared: %s", async (declared) => {
    const source = seamSource(true);
    if (!declared) delete source.relations![0].ports;
    const input = toDrawing(source);
    const runtime = declared ? undefined : await createLayoutRuntime();
    const previous = snapshot(buildScene(input, { runtime }));
    const arrowId = "lm:edge:route:arrow";
    const interior: [number, number][] = [[500, 136], [500, 500], [700, 500], [700, 356], [800, 356]];
    setWorldPoints(previous.elements.find((element) => element.id === arrowId)!, [[344, 136], ...interior]);
    expect(inspectPresentation(input, previous).valid).toBe(true);
    const current = structuredClone(previous);
    moveNode(current, "source", 80, 24);
    setWorldPoints(current.elements.find((element) => element.id === arrowId)!, [[424, 160], ...interior]);

    const result = reconcilePresentation(input, previous, current);
    expect(result.status).toBe("repaired");
    const repaired = apply(current, result);
    expect(worldPoints(repaired.elements.find((element) => element.id === arrowId)!).slice(-interior.length))
      .toEqual(interior);
    expect(inspectPresentation(input, repaired, { baseline: previous }).valid).toBe(true);
  });

  it("repairs an exact declared target port through a necessary clear eight-unit gap", () => {
    const input = toDrawing(fixedPortSource), previous = snapshot(buildScene(input)),
      current = structuredClone(previous);
    moveNode(current, "target", -448, 0);
    const arrow = current.elements.find((element) => element.id === "lm:edge:route:arrow")!;
    setWorldPoints(arrow, [[344, 136], [352, 135.6]]);

    const result = reconcilePresentation(input, previous, current);
    expect(result.status).toBe("repaired");
    const repaired = apply(current, result), output = worldPoints(repaired.elements.find(
      (element) => element.id === "lm:edge:route:arrow",
    )!);
    expect(output).toEqual([[344, 136], [352, 136]]);
    expect(legLength(output, true)).toBe(8);
    expect(inspectPresentation(input, repaired).valid).toBe(true);
  });

  it("keeps a necessary exact eight-unit gap when no readable approach fits", () => {
    const input = toDrawing(fixedPortSource), previous = snapshot(buildScene(input)),
      current = structuredClone(previous);
    moveNode(current, "target", -448, 0);
    setWorldPoints(current.elements.find((element) => element.id === "lm:edge:route:arrow")!,
      [[344, 136], [352, 136]]);

    const result = reconcilePresentation(input, previous, current);
    expect(result.status).toBe("repaired");
    const repaired = apply(current, result), output = worldPoints(repaired.elements.find(
      (element) => element.id === "lm:edge:route:arrow",
    )!);
    expect(output).toEqual([[344, 136], [352, 136]]);
    expect(inspectPresentation(input, repaired).valid).toBe(true);
    expect(inspectPresentation(input, repaired, { baseline: previous }).valid).toBe(true);
  });

  it("refuses a physically impossible live declared-port repair without partial patches", () => {
    const input = toDrawing(fixedPortSource), previous = snapshot(buildScene(input)),
      current = structuredClone(previous);
    moveNode(current, "target", -456, 20);
    const arrow = current.elements.find((element) => element.id === "lm:edge:route:arrow")!;
    setWorldPoints(arrow, [[344, 136], [344, 156]]);
    const incoming = structuredClone(current.elements);

    const result = reconcilePresentation(input, previous, current);
    expect(result.status).toBe("refused");
    expect(result.patches).toEqual([]);
    expect(result.geometry).toEqual(current.geometry);
    expect(result.diagnostics).toContainEqual(expect.objectContaining({
      code: "DECLARED_ROUTE_OBSTRUCTED",
      path: "/relations/route",
    }));
    expect(current.elements).toEqual(incoming);
  });

  it("refuses readable declared legs that enter the opposite endpoint cards", () => {
    const input = toDrawing(touchingPortSource), previous = snapshot(buildScene(input)),
      current = structuredClone(previous);
    moveNode(current, "target", -456, 0);
    const arrow = current.elements.find((element) => element.id === "lm:edge:route:arrow")!;
    setWorldPoints(arrow, [[344, 136], [380, 136], [380, 270], [310, 270], [310, 156], [344, 156]]);

    const result = reconcilePresentation(input, previous, current);
    expect(result.status).toBe("refused");
    expect(result.patches).toEqual([]);
    expect(result.diagnostics).toContainEqual(expect.objectContaining({
      code: "DECLARED_ROUTE_OBSTRUCTED",
      path: "/relations/route",
    }));
  });

  it("rejects an unsafe declared corridor only when a live baseline proves the whole-card move", () => {
    const input = toDrawing(touchingPortSource), previous = snapshot(buildScene(input)),
      current = structuredClone(previous);
    moveNode(current, "target", -456, 0);
    setWorldPoints(current.elements.find((element) => element.id === "lm:edge:route:arrow")!,
      [[344, 136], [344, 156]]);

    const live = inspectPresentation(input, current, { baseline: previous });
    expect(live.valid).toBe(false);
    expect(live.diagnostics).toContainEqual(expect.objectContaining({
      code: "DECLARED_ROUTE_OBSTRUCTED",
      path: "/relations/route",
    }));
    expect(inspectPresentation(input, current).diagnostics).not.toContainEqual(
      expect.objectContaining({ code: "DECLARED_ROUTE_OBSTRUCTED" }),
    );
  });

  it("refuses endpoint edits, foreign binding, incomplete card movement and forged metadata", () => {
    const input = toDrawing(fixedPortSource),
      previous = snapshot(buildScene(input));

    const endpointEdit = structuredClone(previous),
      endpointArrow = endpointEdit.elements.find(
        (element) => element.id === "lm:edge:route:arrow",
      )!;
    const endpointPoints = worldPoints(endpointArrow);
    endpointPoints[0][1] += 12;
    setWorldPoints(endpointArrow, endpointPoints);
    expect(reconcilePresentation(input, previous, endpointEdit).status).toBe(
      "refused",
    );

    const rebound = structuredClone(previous);
    moveNode(rebound, "target", 80, 0);
    rebound.elements.find(
      (element) => element.id === "lm:edge:route:arrow",
    )!.endBinding!.elementId = "lm:node:source:shape";
    expect(reconcilePresentation(input, previous, rebound).status).toBe(
      "refused",
    );

    const partial = structuredClone(previous);
    partial.elements.find(
      (element) => element.id === "lm:node:target:shape",
    )!.x += 80;
    const partialArrow = partial.elements.find(
      (element) => element.id === "lm:edge:route:arrow",
    )!;
    const partialPoints = worldPoints(partialArrow);
    partialPoints.at(-1)![0] += 80;
    setWorldPoints(partialArrow, partialPoints);
    expect(reconcilePresentation(input, previous, partial).status).toBe(
      "refused",
    );

    const forged = structuredClone(previous);
    moveNode(forged, "target", 80, 0);
    // Valid label-placement history is mutable; semantic part identity is not.
    forged.geometry.parts.find(part => part.elementId === "lm:edge:route:arrow")!.subjectId = "other";
    expect(reconcilePresentation(input, previous, forged).status).toBe(
      "refused",
    );
  });

  it("does not invent a stationary endpoint repair for a relation without declared ports", async () => {
    const noPorts: DiagramSource = {
      ...structuredClone(fixedPortSource),
      id: "no-fixed-ports",
      relations: [{ id: "route", from: "source", to: "target", label: "moves" }],
    };
    const input = toDrawing(noPorts),
      previous = snapshot(
        buildScene(input, { runtime: await createLayoutRuntime() }),
      ),
      current = structuredClone(previous),
      beforeStart = worldPoints(
        previous.elements.find(
          (element) => element.id === "lm:edge:route:arrow",
        )!,
      )[0];
    moveNode(current, "target", 80, 0);
    const arrow = current.elements.find(
      (element) => element.id === "lm:edge:route:arrow",
    )!;
    const points = worldPoints(arrow);
    points.at(-1)![0] += 80;
    setWorldPoints(arrow, points);
    const repaired = apply(current, reconcilePresentation(input, previous, current));
    expect(
      worldPoints(
        repaired.elements.find(
          (element) => element.id === "lm:edge:route:arrow",
        )!,
      )[0],
    ).toEqual(beforeStart);
  });

  it("forwards the remaining inspection budget through verified card-move repair", () => {
    const input = toDrawing(fixedPortSource),
      previous = snapshot(buildScene(input)),
      current = structuredClone(previous);
    moveNode(current, "target", 80, 0);
    const budget = createWorkBudget("inspection");
    budget.charge("comparisons", DRAW_RESOURCE_LIMITS.comparisons, "/test");
    expect(() => reconcileDiagramEndpoints(drawingModel(input), hydrateSnapshot(previous),
      hydrateSnapshot(current), budget)).toThrow(LayoutResourceError);
  });

  it("does not materialize bridge obstacles before an exact route returns", () => {
    const source = structuredClone(fixedPortSource);
    source.relations![0].label = "";
    const input = toDrawing(source), previous = snapshot(buildScene(input)),
      current = structuredClone(previous);
    moveNode(current, "target", 80, 0);
    setWorldPoints(current.elements.find((element) => element.id === "lm:edge:route:arrow")!,
      [[344, 136], [880, 136]]);
    const run = (annotation: boolean) => {
      const budget = createWorkBudget("inspection"), model = drawingModel(input, { budget });
      budget.charge("values", 999806, "/test/precharge");
      const elements = hydrateSnapshot(current);
      if (annotation) elements.push({ id: "portable-note", type: "text", x: 2000, y: 2000,
        width: 40, height: 20, text: "note", originalText: "note", isDeleted: false, groupIds: [] } as any);
      return reconcileDiagramEndpoints(model, hydrateSnapshot(previous), elements, budget);
    };
    for (const annotation of [false, true]) {
      const repaired = run(annotation), arrow = repaired.find((element) => element.id === "lm:edge:route:arrow")!;
      expect(worldPoints(arrow)).toEqual([[344, 136], [880, 136]]);
    }
  });

  it("keeps actual bridge inventory and candidates inside the remaining budget", () => {
    const input = toDrawing(reversedVerticalPortSource), previous = snapshot(buildScene(input)),
      current = structuredClone(previous);
    moveNode(current, "target", 420, 320);
    setWorldPoints(current.elements.find((element) => element.id === "lm:edge:route:arrow")!,
      [[212, 300], [212, 192]]);
    const budget = createWorkBudget("inspection"), model = drawingModel(input, { budget });
    budget.charge("values", 999712, "/test/precharge");
    expect(() => reconcileDiagramEndpoints(model, hydrateSnapshot(previous),
      hydrateSnapshot(current), budget)).toThrow(LayoutResourceError);
  });
});
