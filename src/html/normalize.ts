import type { ElementLike, PointTuple } from "../authoring/bounds.js";
import { getAssetProvenance, getElementMeta, type AssetProvenanceMeta, type ElementSemanticMeta } from "../authoring/htmlMeta.js";
import type { ExcalidrawSceneObject } from "../authoring/scene.js";
import type { SourceDiagnostic } from "../source/types.js";
import { sanitizeSvgForSymbol, validateImagePayload } from "./sanitize.js";

interface Primitive {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
  seed: number;
  roughness: number;
  stroke: string;
  fill: string;
  strokeWidth: number;
  fillStyle: "solid" | "hachure" | "cross-hatch";
  strokeStyle: "solid" | "dashed" | "dotted";
  opacity: number;
  roundness: { type: number; value?: number } | null;
  groupIds: string[];
  meta?: ElementSemanticMeta;
}

export interface NormalizedShape extends Primitive {
  type: "rectangle" | "ellipse" | "diamond";
}

export interface NormalizedText extends Primitive {
  type: "text";
  text: string;
  fontSize: number;
  fontFamily: number;
  lineHeight: number;
  textAlign: "left" | "center" | "right";
  verticalAlign: "top" | "middle" | "bottom";
  autoResize: boolean;
}

export type Arrowhead = "arrow" | "triangle" | "triangle_outline" | "diamond" | "diamond_outline"
  | "crowfoot_one" | "crowfoot_many";

export interface NormalizedLine extends Primitive {
  type: "line" | "arrow";
  points: PointTuple[];
  closed: boolean;
  startArrowhead?: Arrowhead;
  endArrowhead?: Arrowhead;
  linkedElements: string[];
}

export interface NormalizedImage extends Primitive {
  type: "image";
  fileId: string;
  mediaType: string;
  dataUrl: string;
  svg?: { viewBox: string; preserveAspectRatio?: string; innerMarkup: string; hasCurrentColor: boolean };
  provenance?: AssetProvenanceMeta;
  scale: PointTuple;
}

export type NormalizedElement = NormalizedShape | NormalizedText | NormalizedLine | NormalizedImage;

export interface NormalizedScene {
  elements: NormalizedElement[];
  diagnostics: SourceDiagnostic[];
}

const number = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const string = (value: unknown): value is string => typeof value === "string";
const finiteOr = (value: unknown, fallback: number) => number(value) ? value : fallback;
const point = (value: unknown): value is PointTuple => Array.isArray(value) && value.length === 2 && value.every(number);

export function dedupePoints(points: PointTuple[]): PointTuple[] {
  return points.filter(([x, y], index, list) => !index || x !== list[index - 1][0] || y !== list[index - 1][1]);
}

/** Only a closed line has an SVG fill. Arrows always use their stroke. */
export function isClosedLine(type: unknown, points: unknown): boolean {
  if (type !== "line" || !Array.isArray(points) || !points.every(point)) return false;
  const path = dedupePoints(points);
  return path.length >= 4
    && Math.hypot(path[0][0] - path.at(-1)![0], path[0][1] - path.at(-1)![1]) <= 1e-3;
}

export function normalizeScene(scene: ExcalidrawSceneObject): NormalizedScene {
  const diagnostics: SourceDiagnostic[] = [];
  const elements: NormalizedElement[] = [];
  const ids = new Set<string>();
  const images = new Map<string, ReturnType<typeof readImage>>();
  const sourceSvgs = new Map<string, ReturnType<typeof sanitizeSvgForSymbol>>();

  for (const [index, source] of scene.elements.entries()) {
    if (source.isDeleted === true) continue;
    const report = (code: string, message: string, severity: "warning" | "error" = "warning") => {
      diagnostics.push({ code, path: `$.elements[${index}]`, message, severity });
    };
    const { id, x, y, width, height, type } = source;
    if (!string(id) || !id || ids.has(id)) {
      report("HTML_INVALID_ELEMENT_ID", "Expected a unique, nonempty element ID.", "error");
      continue;
    }
    if (!number(x) || !number(y) || !number(width) || !number(height)
      || width < 0 || height < 0 || !Number.isFinite(x + width) || !Number.isFinite(y + height)
      || (source.angle !== undefined && !number(source.angle))) {
      report("HTML_INVALID_GEOMETRY", `Element '${id}' has invalid coordinates or dimensions.`, "error");
      continue;
    }
    ids.add(id);
    const roundness = source.roundness as { type?: unknown; value?: unknown } | null;
    const base: Primitive = {
      id, x, y, width, height,
      angle: finiteOr(source.angle, 0) % (2 * Math.PI),
      seed: Math.trunc(finiteOr(source.seed, 1)) || 1,
      roughness: Math.max(0, finiteOr(source.roughness, 0)),
      stroke: string(source.strokeColor) ? source.strokeColor : "#000000",
      fill: string(source.backgroundColor) ? source.backgroundColor : "transparent",
      strokeWidth: Math.max(0, finiteOr(source.strokeWidth, 1)),
      opacity: Math.min(100, Math.max(0, finiteOr(source.opacity, 100))) / 100,
      fillStyle: source.fillStyle === "hachure" || source.fillStyle === "cross-hatch" ? source.fillStyle : "solid",
      strokeStyle: source.strokeStyle === "dashed" || source.strokeStyle === "dotted" ? source.strokeStyle : "solid",
      roundness: number(roundness?.type)
        ? { type: roundness.type, value: number(roundness.value) ? roundness.value : undefined }
        : null,
      groupIds: Array.isArray(source.groupIds) ? source.groupIds.filter(string) : [],
      meta: getElementMeta(source),
    };
    switch (type) {
      case "rectangle":
      case "ellipse":
      case "diamond":
        elements.push({ ...base, type });
        break;
      case "text":
        if (!string(source.text) || !number(source.fontSize) || source.fontSize <= 0) {
          report("HTML_INVALID_TEXT", `Text '${id}' requires text and a positive font size.`, "error");
          break;
        }
        elements.push({
          ...base, type,
          text: source.text,
          fontSize: source.fontSize,
          fontFamily: finiteOr(source.fontFamily, 2),
          lineHeight: Math.max(0.01, finiteOr(source.lineHeight, 1.22)),
          textAlign: source.textAlign === "center" || source.textAlign === "right" ? source.textAlign : "left",
          verticalAlign: source.verticalAlign === "middle" || source.verticalAlign === "bottom" ? source.verticalAlign : "top",
          autoResize: source.autoResize !== false,
        });
        break;
      case "line":
      case "arrow": {
        if (!Array.isArray(source.points) || !source.points.length || !source.points.every(point)
          || !source.points.every(([px, py]) => Number.isFinite(x + px) && Number.isFinite(y + py))) {
          report("HTML_INVALID_GEOMETRY", `Connector '${id}' requires finite points.`, "error");
          break;
        }
        function arrowhead(value: unknown) {
          if (value === "arrow" || value === "triangle" || value === "triangle_outline"
            || value === "diamond" || value === "diamond_outline"
            || value === "crowfoot_one" || value === "crowfoot_many") return value;
          if (value != null) report("HTML_UNSUPPORTED_ARROWHEAD", `Unsupported arrowhead on '${id}': ${String(value)}.`);
        }
        elements.push({
          ...base, type,
          // Test in local coordinates so translating the shape cannot change its fill.
          closed: isClosedLine(type, source.points),
          points: source.points.map(([px, py]) => [x + px, y + py]),
          startArrowhead: arrowhead(source.startArrowhead),
          endArrowhead: arrowhead(source.endArrowhead),
          linkedElements: [linkedId(source.startBinding), linkedId(source.endBinding)].filter(string),
        });
        break;
      }
      case "image": {
        const fileId = source.fileId;
        if (!string(fileId) || !Object.hasOwn(scene.files, fileId)) {
          report("HTML_INVALID_IMAGE", `Image '${id}' has no matching file.`);
          break;
        }
        const provenance = getAssetProvenance(source);
        let image = images.get(fileId);
        if (!image) {
          image = readImage(scene.files[fileId]);
          images.set(fileId, image);
        }
        if (!image.ok) {
          report("HTML_INVALID_IMAGE", `Image '${id}': ${image.reason}`);
          break;
        }
        let svg = image.svg;
        if (svg && provenance?.rawSvg !== undefined) {
          let original = sourceSvgs.get(provenance.rawSvg);
          if (!original) {
            original = sanitizeSvgForSymbol(provenance.rawSvg);
            sourceSvgs.set(provenance.rawSvg, original);
          }
          if (!original.ok) {
            report("HTML_INVALID_IMAGE", `Image '${id}': ${original.reason}`);
            break;
          }
          svg = original;
        }
        elements.push({
          ...base, type, fileId, provenance,
          mediaType: image.mediaType,
          dataUrl: image.dataUrl,
          svg,
          scale: point(source.scale) ? [source.scale[0] < 0 ? -1 : 1, source.scale[1] < 0 ? -1 : 1] : [1, 1],
        });
        break;
      }
      default:
        report("HTML_UNSUPPORTED_ELEMENT", `Unsupported element type: ${String(type)}.`);
    }
  }

  return { elements, diagnostics };
}

function linkedId(binding: unknown): string | undefined {
  const id = (binding as ElementLike | null)?.elementId;
  return string(id) ? id : undefined;
}

function readImage(file: Record<string, unknown>) {
  const match = string(file?.dataURL) && /^data:([a-z0-9+/-]+);base64,([a-z0-9+/]+={0,2})$/i.exec(file.dataURL);
  if (!match || file.mimeType !== match[1] || match[2].length % 4 !== 0) {
    return { ok: false, reason: "Invalid base64 data URL or media type." } as const;
  }
  const [, mediaType, encoded] = match;
  const bytes = Buffer.from(encoded, "base64");
  const result = validateImagePayload(mediaType, bytes);
  if (!result.ok) return result;
  const svg = result.svg;
  const par = svg?.preserveAspectRatio ? ` preserveAspectRatio="${svg.preserveAspectRatio}"` : "";
  const safeBytes = svg
    ? Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${svg.viewBox}"${par}>${svg.innerMarkup}</svg>`, "utf8")
    : bytes;
  return { ok: true, mediaType, dataUrl: `data:${mediaType};base64,${safeBytes.toString("base64")}`, svg } as const;
}
