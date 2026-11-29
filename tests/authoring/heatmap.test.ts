import { describe, expect, it } from "vitest";
import { buildDiagramSpec, validateDiagramSpec } from "../../src/index.js";

const spec = {
  template: "chart.heatmap" as const,
  title: "Failed requests",
  rows: ["Search", "Orders"],
  columns: ["Mon", "Tue"],
  values: [[0, 18], [null, 37]],
};

describe("chart.heatmap", () => {
  it("maps the original row and column order, series range and null into editable grouped cells", () => {
    const result = buildDiagramSpec(spec);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
    const cells = result.scene.elements.filter(e => String(e.id).startsWith("cell-"));
    expect(cells.map(e => e.id)).toEqual(["cell-0-0", "cell-0-1", "cell-1-0", "cell-1-1"]);
    expect(cells[0].x).toBe(cells[2].x);
    expect(cells[0].y).toBe(cells[1].y);
    expect(new Set(cells.map(e => e.backgroundColor)).size).toBe(4);
    for (const cell of cells) {
      expect(result.scene.elements.filter(e => JSON.stringify(e.groupIds)===JSON.stringify(cell.groupIds)).map(e=>e.type))
        .toEqual(["rectangle", "text"]);
    }
    expect(result.metadata.range).toEqual([0, 37]);
    const text = result.scene.elements.filter(e => e.type === "text").map(e => e.text);
    expect(text).toEqual(expect.arrayContaining(["Search", "Orders", "Mon", "Tue", "0", "—", "Low 0", "High 37", "No data"]));
  });

  it.each([1.5, NaN, Infinity])("rejects invalid seeds through both public functions", seed => {
    const invalid = validateDiagramSpec(spec, { seed });
    expect(invalid).toMatchObject({ ok: false, diagnostics: [{ code: "INVALID_SEED", path: "$.seed" }] });
    expect(buildDiagramSpec(spec, { seed })).toEqual(invalid);
    expect(buildDiagramSpec(spec, { seed: 1 }).ok).toBe(true);
  });

  it.each([
    [{ values: [[0], [1, 2]] }, "$.values[0]"],
    [{ values: [[0, undefined], [1, 2]] }, "$.values[0][1]"],
    [{ values: [[0, Infinity], [1, 2]] }, "$.values[0][1]"],
    [{ rows: ["Search", " Search "] }, "$.rows"],
    [{ columns: [] }, "$.columns"],
    [{ range: [10, 0] }, "$.range"],
    [{ range: [-1, 20] }, "$.values[1][1]"],
    [{ extra: true }, "$.extra"],
  ])("refuses invalid input before creating a scene", (change, path) => {
    const value = { ...spec, ...change };
    const validated = validateDiagramSpec(value);
    expect(validated.ok).toBe(false);
    expect(validated.diagnostics[0].path).toBe(path);
    expect(buildDiagramSpec(value)).toEqual(validated);
  });

  it("accepts missing-only, constant and explicit ranges and keeps colors finite for large endpoints", () => {
    for (const [values, range] of [
      [[[null, null]], undefined],
      [[[5, 5]], undefined],
      [[[-1, 0]], [-2, 2]],
      [[[-Number.MAX_VALUE, Number.MAX_VALUE]], [-Number.MAX_VALUE, Number.MAX_VALUE]],
    ] as const) {
      const result = buildDiagramSpec({ ...spec, rows: ["Search"], values, ...(range && { range }) });
      expect(result.ok).toBe(true);
      if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
      for (const e of result.scene.elements.filter(e => String(e.id).startsWith("cell-"))) {
        expect(e.backgroundColor).toMatch(/^#[a-f0-9]{6}$/);
      }
    }
  });
});
