import type { SourceDiagnostic } from "../source/types.js";
import {
  hitTooltip,
  objectKey,
  orderBindingsForHits,
  resolveSemanticGraph,
  svgAttrs,
} from "./bindings.js";
import { assertSafeRenderedSvg, decodeXml, escapeXml } from "./sanitize.js";
import type {
  ExternalSvgArtifactInput,
  ExternalSvgPageInput,
  ExternalSvgTargetBinding,
  HtmlArtifactPage,
  HtmlRenderResult,
  HtmlThemeMode,
} from "./types.js";

const SVG_TAG_OR_COMMENT_RE = /<!--[\s\S]*?-->|<\/?[A-Za-z](?:[^>"']|"[^"]*"|'[^']*')*>/g;
const SVG_ATTR_RE = /\s+([A-Za-z_:][A-Za-z0-9_.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

type HitBox = readonly [x: number, y: number, w: number, h: number];

function isFinitePositiveBox(box: unknown): box is HitBox {
  return (
    Array.isArray(box)
    && box.length === 4
    && box.every((value) => typeof value === "number" && Number.isFinite(value))
    && box[2] > 0
    && box[3] > 0
  );
}

function isValidViewBox(viewBox: unknown): viewBox is readonly [number, number, number, number] {
  return isFinitePositiveBox(viewBox);
}

function splitSingleRootSvg(rawSvg: string, pageIndex: number): { openTag: string; innerMarkup: string } {
  const trimmed = rawSvg.trim();
  assertSafeRenderedSvg(trimmed);

  let svgDepth = 0;
  let rootCount = 0;
  let rootOpenStart = -1;
  let rootOpenEnd = -1;
  let rootCloseStart = -1;
  let rootCloseEnd = -1;
  let cursor = 0;

  for (const match of trimmed.matchAll(SVG_TAG_OR_COMMENT_RE)) {
    const start = match.index ?? 0;
    const token = match[0];
    const between = trimmed.slice(cursor, start);
    cursor = start + token.length;

    if (svgDepth === 0 && between.trim().length > 0) {
      throw new Error(`Invalid SVG markup on page ${pageIndex}: unexpected content outside root <svg>.`);
    }
    if (token.startsWith("<!--")) {
      continue;
    }

    const closing = token.startsWith("</");
    const selfClosing = token.endsWith("/>");
    const nameMatch = /^<\/?([A-Za-z][\w:-]*)/.exec(token);
    const tag = nameMatch?.[1].toLowerCase();

    if (svgDepth === 0) {
      if (tag !== "svg" || closing || selfClosing || rootCount > 0) {
        throw new Error(`Invalid SVG markup on page ${pageIndex}: expected a single root <svg>...</svg> element.`);
      }
      rootCount = 1;
      svgDepth = 1;
      rootOpenStart = start;
      rootOpenEnd = start + token.length;
      continue;
    }

    if (tag === "svg") {
      if (closing) {
        svgDepth -= 1;
        if (svgDepth === 0) {
          rootCloseStart = start;
          rootCloseEnd = start + token.length;
        }
      } else if (!selfClosing) {
        svgDepth += 1;
      }
    }
  }

  if (
    rootCount !== 1
    || svgDepth !== 0
    || rootOpenEnd < 0
    || rootCloseStart < rootOpenEnd
    || trimmed.slice(cursor).trim().length > 0
  ) {
    throw new Error(`Invalid SVG markup on page ${pageIndex}: expected a single root <svg>...</svg> element.`);
  }

  return {
    openTag: trimmed.slice(rootOpenStart, rootOpenEnd),
    innerMarkup: trimmed.slice(rootOpenEnd, rootCloseStart),
  };
}

function stripStyleDimensions(style: string): string {
  const kept: string[] = [];
  for (const decl of style.split(";")) {
    const trimmed = decl.trim();
    if (!trimmed) continue;
    const colon = trimmed.indexOf(":");
    if (colon > 0) {
      const prop = trimmed.slice(0, colon).trim().toLowerCase();
      if (prop === "width" || prop === "height") {
        continue;
      }
    }
    kept.push(trimmed);
  }
  return kept.join(";");
}

function normalizeRootSvgOpenTag(
  openTag: string,
  viewBox: readonly [number, number, number, number],
  defaultAriaLabel: string,
): string {
  const attrSection = openTag.slice(4, -1);
  let existingClass: string | undefined;
  let existingAriaLabel: string | undefined;
  const preserved = new Map<string, { rawName: string; value: string }>();

  for (const match of attrSection.matchAll(SVG_ATTR_RE)) {
    const rawName = match[1];
    const lowerName = rawName.toLowerCase();
    const rawValue = match[2] !== undefined ? match[2] : match[3] ?? "";
    const value = decodeXml(rawValue);

    if (lowerName === "class") {
      existingClass = value;
      continue;
    }
    if (lowerName === "aria-label") {
      existingAriaLabel = value;
      continue;
    }
    if (
      lowerName === "xmlns"
      || lowerName === "viewbox"
      || lowerName === "width"
      || lowerName === "height"
      || lowerName === "role"
    ) {
      continue;
    }
    if (lowerName === "preserveaspectratio") {
      if (value.trim().toLowerCase() === "none") {
        preserved.delete("preserveaspectratio");
        continue;
      }
      preserved.set("preserveaspectratio", { rawName: "preserveAspectRatio", value });
      continue;
    }
    if (lowerName === "style") {
      const cleanedStyle = stripStyleDimensions(value);
      if (cleanedStyle.length > 0) {
        preserved.set("style", { rawName: "style", value: cleanedStyle });
      } else {
        preserved.delete("style");
      }
      continue;
    }
    preserved.set(lowerName, { rawName, value });
  }

  const classList = (existingClass ?? "").split(/\s+/).filter((token) => token.length > 0);
  if (!classList.includes("ld-svg")) {
    classList.unshift("ld-svg");
  }
  const ariaLabel = existingAriaLabel && existingAriaLabel.trim().length > 0
    ? existingAriaLabel
    : defaultAriaLabel;

  const preservedAttrs = [...preserved.values()]
    .map(({ rawName, value }) => ` ${rawName}="${escapeXml(value)}"`)
    .join("");

  return `<svg${svgAttrs({
    class: classList.join(" "),
    xmlns: "http://www.w3.org/2000/svg",
    viewBox: viewBox.join(" "),
    width: viewBox[2],
    height: viewBox[3],
    role: "img",
    "aria-label": ariaLabel,
  })}${preservedAttrs}>`;
}

function renderExternalHit(
  key: string,
  binding: ExternalSvgTargetBinding,
  hitAttributes: string,
  tooltip: string,
  hitPath: string,
  report: (code: string, path: string, message: string) => void,
): string {
  const { hit } = binding;
  if (!hit || typeof hit !== "object") {
    report("HTML_INVALID_HIT_GEOMETRY", hitPath, `Invalid hit geometry for '${key}'.`);
    return "";
  }

  if (hit.kind === "boxes") {
    if (!Array.isArray(hit.boxes) || hit.boxes.length === 0) {
      report("HTML_INVALID_HIT_GEOMETRY", hitPath, `Hit geometry for '${key}' requires at least one positive box.`);
      return "";
    }
    const validBoxes = hit.boxes.filter(isFinitePositiveBox);
    if (validBoxes.length < hit.boxes.length) {
      report("HTML_INVALID_HIT_GEOMETRY", hitPath, `Hit geometry for '${key}' contains invalid or non-positive boxes.`);
    }
    if (validBoxes.length === 0) {
      return "";
    }
    if (validBoxes.length === 1) {
      const [x, y, width, height] = validBoxes[0];
      return `<rect${hitAttributes}${svgAttrs({ x, y, width, height, rx: 4, fill: "transparent", stroke: "transparent" })}>${tooltip}</rect>`;
    }
    const rects = validBoxes
      .map(([x, y, width, height]) =>
        `<rect${svgAttrs({ class: "ld-hit-outline", x, y, width, height, rx: 4, fill: "transparent", stroke: "transparent" })}/>`,
      )
      .join("");
    return `<g${hitAttributes}>${tooltip}${rects}</g>`;
  }

  if (hit.kind === "path") {
    if (typeof hit.d !== "string" || hit.d.trim().length === 0) {
      report("HTML_INVALID_HIT_GEOMETRY", hitPath, `Path hit geometry for '${key}' requires a non-empty 'd' string.`);
      return "";
    }
    const d = hit.d.trim();
    const paths = `<path${svgAttrs({ d, stroke: "transparent", "stroke-width": 14, "pointer-events": "stroke", fill: "none" })}/>`
      + `<path${svgAttrs({ d, class: "ld-hit-outline", "stroke-width": 2, "pointer-events": "none", fill: "none" })}/>`;
    let labelRects = "";
    if (hit.labelBoxes !== undefined) {
      if (!Array.isArray(hit.labelBoxes)) {
        report("HTML_INVALID_HIT_GEOMETRY", hitPath, `Label boxes for '${key}' must be an array.`);
      } else {
        const validLabels = hit.labelBoxes.filter(isFinitePositiveBox);
        if (validLabels.length < hit.labelBoxes.length) {
          report("HTML_INVALID_HIT_GEOMETRY", hitPath, `Label boxes for '${key}' contain invalid or non-positive boxes.`);
        }
        labelRects = validLabels
          .map(([x, y, width, height]) =>
            `<rect${svgAttrs({ x, y, width, height, rx: 3, fill: "transparent", stroke: "transparent" })}/>`,
          )
          .join("");
      }
    }
    return `<g${hitAttributes}>${tooltip}${paths}${labelRects}</g>`;
  }

  report("HTML_INVALID_HIT_GEOMETRY", hitPath, `Unsupported hit geometry kind for '${key}'.`);
  return "";
}

function compilePage(
  page: ExternalSvgPageInput,
  pageIndex: number,
  defaultAriaLabel: string,
  diagnostics: SourceDiagnostic[],
): HtmlArtifactPage {
  if (!page || typeof page !== "object") {
    throw new Error(`Invalid ExternalSvgPageInput at index ${pageIndex}: expected an object.`);
  }
  if (typeof page.id !== "string" || page.id.trim().length === 0) {
    throw new Error(`Invalid ExternalSvgPageInput at index ${pageIndex}: expected a non-empty string id.`);
  }
  if (typeof page.svg !== "string") {
    throw new Error(`Invalid ExternalSvgPageInput at index ${pageIndex}: expected svg markup string.`);
  }
  if (!isValidViewBox(page.viewBox)) {
    throw new Error(
      `Invalid ExternalSvgPageInput at index ${pageIndex}: expected finite positive viewBox [x, y, width, height].`,
    );
  }
  if (!Array.isArray(page.bindings)) {
    throw new Error(`Invalid ExternalSvgPageInput at index ${pageIndex}: expected bindings array.`);
  }

  const pagePath = `$.pages[${pageIndex}]`;
  const report = (code: string, path: string, message: string) =>
    diagnostics.push({ code, path, message, severity: "warning" });

  const { openTag, innerMarkup } = splitSingleRootSvg(page.svg, pageIndex);
  const viewBox: [number, number, number, number] = [
    page.viewBox[0],
    page.viewBox[1],
    page.viewBox[2],
    page.viewBox[3],
  ];
  const normalizedOpenTag = normalizeRootSvgOpenTag(openTag, viewBox, defaultAriaLabel);

  const bindings = new Map<string, ExternalSvgTargetBinding>();
  const bindingIndices = new Map<string, number>();
  for (const [index, binding] of page.bindings.entries()) {
    const key = objectKey(binding.target);
    if (bindings.has(key)) {
      report("HTML_DUPLICATE_BINDING", `${pagePath}.bindings[${index}]`, `Duplicate binding for '${key}'.`);
      continue;
    }
    bindings.set(key, binding);
    bindingIndices.set(key, index);
  }

  const semantics = resolveSemanticGraph(bindings, page.details, diagnostics, {
    bindingsPath: `${pagePath}.bindings`,
    detailsPath: `${pagePath}.details`,
  });

  const ordered = orderBindingsForHits(bindings);
  const hits = ordered.map(([key, binding]) => {
    const object = semantics.objects[key];
    const tooltip = hitTooltip(object);
    const hitAttributes = svgAttrs({
      class: "ld-hit",
      "data-locus-hit": key,
      "data-locus-object": key,
      "data-locus-kind": binding.target.kind,
      "data-locus-role": binding.role,
      "data-locus-parent": semantics.parents.get(key),
      "aria-label": object.title,
    });
    const bindingIndex = bindingIndices.get(key) ?? 0;
    return renderExternalHit(key, binding, hitAttributes, tooltip, `${pagePath}.bindings[${bindingIndex}].hit`, report);
  });

  const finalSvg = `${normalizedOpenTag}${innerMarkup}<g class="ld-hits">${hits.join("")}</g></svg>`;
  assertSafeRenderedSvg(finalSvg);

  const minFontSize =
    typeof page.minFontSize === "number" && Number.isFinite(page.minFontSize) && page.minFontSize >= 0
      ? page.minFontSize
      : 0;
  const edgeEndpoints = Object.keys(semantics.edgeEndpoints).length > 0
    ? { ...semantics.edgeEndpoints }
    : undefined;

  return {
    id: page.id,
    svg: finalSvg,
    width: viewBox[2],
    height: viewBox[3],
    viewBox,
    minFontSize,
    objects: semantics.objects,
    roles: semantics.roles,
    adjacency: semantics.adjacency,
    branches: semantics.branches,
    ...(edgeEndpoints ? { edgeEndpoints } : {}),
  };
}

export function compileSvgHtmlArtifact(input: ExternalSvgArtifactInput): HtmlRenderResult {
  if (!input || typeof input !== "object" || !Array.isArray(input.pages) || input.pages.length === 0) {
    throw new Error("Invalid ExternalSvgArtifactInput: expected at least one page.");
  }

  const id = input.id ?? "diagram";
  const title = input.title ?? "Diagram";
  const theme: HtmlThemeMode = input.theme ?? "editorial";
  const sketchPalette = input.sketchPalette;
  const diagnostics: SourceDiagnostic[] = [];

  const pages = input.pages.map((page, index) => compilePage(page, index, title, diagnostics));

  return {
    artifact: {
      format: "locus-draw-html",
      version: 1,
      id,
      title,
      theme,
      ...(sketchPalette !== undefined ? { sketchPalette } : {}),
      resources: {},
      pages,
    },
    diagnostics,
  };
}
