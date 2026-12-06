import { measureText } from "../text.js";
import { Scene } from "../scene.js";
import { textWidth } from "../../card/text-fit.js";
import { elementBounds } from "../bounds.js";
import { error, isPlainObject, optionalString, rejectUnknownFields, validateSeed } from "../schema.js";
import type { DiagramDiagnostic, DiagramSpecOptions } from "../schema.js";
import { validateDiagram } from "../validate.js";
import type { ValidationResult } from "../validate.js";

export interface HeatmapSpec {
  template: "chart.heatmap";
  title?: string;
  rows: readonly string[];
  columns: readonly string[];
  values: readonly (readonly (number | null)[])[];
  range?: readonly [number, number];
}

export interface NormalizedHeatmapSpec extends Omit<HeatmapSpec, "title" | "range"> {
  title: string;
  range: [number, number] | null;
}

type InvalidHeatmap = { ok: false; diagnostics: DiagramDiagnostic[]; geometry?: ValidationResult };
type Validation = { ok: true; value: NormalizedHeatmapSpec; diagnostics: DiagramDiagnostic[] } | InvalidHeatmap;

type BuildResult = InvalidHeatmap | {
  ok: true;
  scene: Scene;
  geometry: ValidationResult;
  metadata: { template: "chart.heatmap"; range: [number, number] | null };
  diagnostics: DiagramDiagnostic[];
};

function invalid(path: string, message: string): InvalidHeatmap {
  return { ok: false, diagnostics: [error("INVALID_DOCUMENT", path, message)] };
}

function axis(input: unknown): input is string[] {
  if (!Array.isArray(input) || input.length === 0) return false;
  const seen = new Set<string>();
  for (const label of input) {
    if (typeof label !== "string" || !label.trim() || seen.has(label.trim())) return false;
    seen.add(label.trim());
  }
  return true;
}

export function validateHeatmap(input: unknown, options: DiagramSpecOptions = {}): Validation {
  if (!isPlainObject(input) || input.template !== "chart.heatmap") {
    return invalid("$.template", "Expected chart.heatmap.");
  }
  const diagnostics: DiagramDiagnostic[] = [];
  validateSeed(options.seed, diagnostics);
  rejectUnknownFields(input, ["template", "title", "rows", "columns", "values", "range"], "$", diagnostics);
  const title = optionalString(input, "title", "$.title", undefined, diagnostics) ?? "Heatmap";
  if (diagnostics.length) return { ok: false, diagnostics };
  const { rows, columns } = input;
  if (!axis(rows)) return invalid("$.rows", "Use a nonempty list of distinct row names.");
  if (!axis(columns)) return invalid("$.columns", "Use a nonempty list of distinct column names.");

  let range: [number, number] | null = null;
  if ("range" in input) {
    const bounds = input.range;
    if (!Array.isArray(bounds) || bounds.length !== 2 || !Number.isFinite(bounds[0]) ||
      !Number.isFinite(bounds[1]) || bounds[0] > bounds[1]) {
      return invalid("$.range", "Provide two finite endpoints in ascending order.");
    }
    range = [bounds[0], bounds[1]];
  }
  if (!Array.isArray(input.values) || input.values.length !== rows.length) {
    return invalid("$.values", "Provide one row of measurements per row name.");
  }
  let min = Infinity, max = -Infinity;
  const values: (number | null)[][] = [];
  for (const [r, row] of input.values.entries()) {
    if (!Array.isArray(row) || row.length !== columns.length) {
      return invalid(`$.values[${r}]`, `Expected ${columns.length} measurements in this row.`);
    }
    const cells: (number | null)[] = [];
    for (const [c, value] of row.entries()) {
      if (value !== null) {
        if (typeof value !== "number" || !Number.isFinite(value)) {
          return invalid(`$.values[${r}][${c}]`, "Use a finite number or null for missing data.");
        }
        if (range && (value < range[0] || value > range[1])) {
          return invalid(`$.values[${r}][${c}]`, "Value lies outside the specified range.");
        }
        min = Math.min(min, value);
        max = Math.max(max, value);
      }
      cells.push(value);
    }
    values.push(cells);
  }
  if (!range && min !== Infinity) range = [min, max];
  return { ok: true, value: {
    template: "chart.heatmap", title, rows: rows.map(s => s.trim()),
    columns: columns.map(s => s.trim()), values, range,
  }, diagnostics };
}

const palette = ["#e9f3fa", "#bcdced", "#83b6d4", "#4e8cad", "#235a79"];
const missing = "#e0e1e3";

function color(value: number | null, range: [number, number] | null) {
  if (value === null || !range) return missing;
  const [low, high] = range;
  if (low === high) return palette[2];
  // Scaling first avoids an infinite span for opposite-sign finite extremes.
  const span = high - low;
  const fraction = Number.isFinite(span) ? (value - low) / span : (value / 2 - low / 2) / (high / 2 - low / 2);
  const scaled = fraction * (palette.length - 1);
  const from = Math.min(Math.floor(scaled), palette.length - 2);
  const weights = scaled - from;
  const channel = (hex: string, offset: number) => parseInt(hex.slice(offset, offset + 2), 16);
  return "#" + [1, 3, 5].map(offset => {
    const a = channel(palette[from], offset), b = channel(palette[from + 1], offset);
    return Math.round(a + (b - a) * weights).toString(16).padStart(2, "0");
  }).join("");
}

export function buildHeatmap(input: unknown, options: DiagramSpecOptions = {}): BuildResult {
  const validation = validateHeatmap(input, options);
  if (!validation.ok) return validation;
  const { title, rows, columns, values, range } = validation.value;
  const scene = new Scene({ style: options.style, seed: options.seed ?? 42, now: 0 });
  const labelSize = 16;
  const padding = 12;
  const gap = 4;
  const measure = (value: string) => {
    const metrics = measureText(value, { size: labelSize, family: 2 });
    return { height: metrics.height, width: Math.ceil(Math.max(metrics.width, textWidth(value, labelSize, "helvetica"))) };
  };
  const label = (x: number, y: number, value: string, ink = "#203547") =>
    scene.text(x, y, value, { size: labelSize, width: measure(value).width, family: 2, color: ink });
  const display = (value: number | null) => value === null ? "—" : String(value);

  let cellWidth = 72, cellHeight = 48, rowLabelWidth = 0, columnLabelHeight = 0;
  for (const row of rows) {
    const box = measure(row);
    rowLabelWidth = Math.max(rowLabelWidth, box.width);
    cellHeight = Math.max(cellHeight, box.height + 2 * padding);
  }
  for (const column of columns) {
    const box = measure(column);
    cellWidth = Math.max(cellWidth, box.width + 2 * padding);
    columnLabelHeight = Math.max(columnLabelHeight, box.height);
  }
  for (const row of values) {
    for (const value of row) cellWidth = Math.max(cellWidth, measure(display(value)).width + 2 * padding);
  }

  const titleText = scene.text(20, 18, title, { size: 26, family: 2, color: "#203547", textRole: "title" });
  const headerY = elementBounds(titleText).bottom + 20;
  const left = 20 + rowLabelWidth + 18;
  const top = headerY + columnLabelHeight + 10;
  columns.forEach((name, c) => {
    label(left + c * (cellWidth + gap) + (cellWidth - measure(name).width) / 2, headerY, name);
  });
  const issues = [];
  for (const [r, row] of values.entries()) {
    const y = top + r * (cellHeight + gap);
    label(20, y + (cellHeight - measure(rows[r]).height) / 2, rows[r]);
    for (const [c, value] of row.entries()) {
      const x = left + c * (cellWidth + gap);
      const fill = color(value, range);
      const body = scene.rect(x, y, cellWidth, cellHeight, { color: "#718595", strokeWidth: 1 });
      const id = `cell-${r}-${c}`;
      body.id = id;
      body.fillStyle = "solid";
      body.backgroundColor = fill;
      body.roughness = 0;
      body.roundness = null;
      const shown = display(value), bounds = measure(shown);
      const ink = parseInt(fill.slice(3, 5), 16) < 130 ? "#ffffff" : "#172c3b";
      const text = label(x + (cellWidth - bounds.width) / 2, y + (cellHeight - bounds.height) / 2, shown, ink);
      scene.group([body, text]);
      // Grid spacing is fixed; validate each cell's text without comparing unrelated rows.
      issues.push(...validateDiagram({ blocks: [{ id, bounds: elementBounds(body), texts: [text], padding: 0 }] }).issues);
    }
  }

  let keyX = 20;
  const keyY = top + rows.length * (cellHeight + gap) + 18;
  const swatch = (fill: string, description: string) => {
    const chip = scene.rect(keyX, keyY, 20, 20, { color: "#718595", strokeWidth: 1 });
    chip.fillStyle = "solid";
    chip.backgroundColor = fill;
    chip.roughness = 0;
    chip.roundness = null;
    const text = label(keyX + 28, keyY, description);
    scene.group([chip, text]);
    keyX += 44 + measure(description).width;
  };
  if (range) {
    const [low, high] = range;
    swatch(color(low, range), low === high ? String(low) : `Low ${low}`);
    if (low !== high) swatch(color(high, range), `High ${high}`);
  }
  swatch(missing, "No data");
  const errors = issues.filter(issue => issue.severity === "error");
  const geometry = { ok: errors.length === 0, issues, errors, warnings: issues.filter(issue => issue.severity === "warn") };
  const diagnostics: DiagramDiagnostic[] = issues.map(issue => ({
    code: "GEOMETRY_ERROR", path: "$.values", message: issue.message,
    severity: issue.severity === "error" ? "error" : "warning",
  }));
  if (!geometry.ok) return { ok: false, diagnostics, geometry };
  return { ok: true, scene, diagnostics, geometry, metadata: { template: "chart.heatmap", range } };
}
