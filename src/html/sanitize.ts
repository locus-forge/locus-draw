import { commonMarkVisibleText, parseCommonMarkBody, type CommonMarkNode } from "../markdown/index.js";

const xmlEntities: Record<string, string> = {
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
};

export function escapeXml(value: string): string {
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ud800-\udfff\ufffe\uffff]/gu, "\uFFFD")
    .replace(/[&<>"']/g, (character) => xmlEntities[character]);
}

export const escapeHtml = escapeXml;

export function escapeJsonForScript(value: unknown): string {
  return (JSON.stringify(value) ?? "null").replace(/[<>&\u2028\u2029]/g, (character) =>
    `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`);
}

type SafeSvg = {
  ok: true;
  viewBox: string;
  preserveAspectRatio?: string;
  innerMarkup: string;
  hasCurrentColor: boolean;
};
type Rejected = { ok: false; reason: string };

const PRESERVE_ASPECT_RATIO_RE = /^(?:none|(?:x(?:Min|Mid|Max)Y(?:Min|Mid|Max))(?:\s+(?:meet|slice))?)$/;
const SVG_TAG_OR_COMMENT_RE = /<!--[\s\S]*?-->|<\/?[A-Za-z](?:[^>"']|"[^"]*"|'[^']*')*>/g;
const SVG_ATTR_RE = /(\s)([A-Za-z_:][A-Za-z0-9_.:-]*)(\s*=\s*)(?:"([^"]*)"|'([^']*)')/g;
const SVG_URL_REF_RE = /url\(\s*(["']?)#([^)'"\s]+)\1\s*\)/g;
const SAFE_RENDERED_SVG_TAGS = new Set([
  "svg", "defs", "symbol", "g", "path", "rect", "circle", "ellipse", "line",
  "polyline", "polygon", "text", "tspan", "use", "image", "title", "desc",
  "clippath", "lineargradient", "radialgradient", "stop",
]);
const SAFE_DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/i;

const svgTags = new Set([
  "svg", "g", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "title", "desc",
  "defs", "clipPath", "linearGradient", "radialGradient", "stop",
]);
const svgAttributes = new Set(`
  id role aria-label x y x1 x2 y1 y2 cx cy r rx ry width height d points version viewBox preserveAspectRatio
  transform fill fill-rule fill-opacity stroke stroke-width stroke-linecap stroke-linejoin stroke-miterlimit
  stroke-dasharray stroke-dashoffset stroke-opacity color opacity clip-path clip-rule clipPathUnits
  gradientUnits gradientTransform spreadMethod fx fy fr offset stop-color stop-opacity vector-effect
`.trim().split(/\s+/));
const localReferences = new Set(["fill", "stroke", "clip-path"]);
const idPattern = /^[a-zA-Z_][\w.-]*$/;
const referencePattern = /^url\(#([a-zA-Z_][\w.-]*)\)$/;
const entityValues: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const reject = (reason: string): Rejected => ({ ok: false, reason });

export function decodeXml(value: string): string {
  return value.replace(/&(?:amp|lt|gt|quot|apos|#\d+|#x[\da-fA-F]+);/g, (entity) => {
    const body = entity.slice(1, -1);
    if (body[0] !== "#") return entityValues[body];
    const code = body[1] === "x" ? Number.parseInt(body.slice(2), 16) : Number(body.slice(1));
    return code <= 0x10ffff ? String.fromCodePoint(code) : "\uFFFD";
  });
}

/** Parse a strictly bounded subset of XML, then serialize only admitted markup. */
export function sanitizeSvgForSymbol(rawSvg: string): SafeSvg | Rejected {
  const source = rawSvg.trim().replace(/^<\?xml\s+[^<>?]*\?>/, "");
  const tokens = /<!--[\s\S]*?-->|<\/?[a-zA-Z][\w-]*(?:"[^"<]*"|'[^'<]*'|[^<>"'])*>|[^<]+/gy;
  const attribute = /\s+([a-zA-Z][\w-]*)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/gy;
  const stack: string[] = [];
  const markup: string[] = [];
  const ids = new Set<string>();
  const references = new Set<string>();
  let viewBox: string | undefined;
  let rootPreserveAspectRatio: string | undefined;
  let rootGroup = false;
  let hasCurrentColor = false;

  while (tokens.lastIndex < source.length) {
    const token = tokens.exec(source)?.[0];
    if (!token) return reject("Malformed SVG markup.");
    if (token.startsWith("<!--")) continue;
    if (token[0] !== "<") {
      if (stack.at(-1) === "title" || stack.at(-1) === "desc") markup.push(escapeXml(decodeXml(token)));
      else if (token.trim()) return reject("Unexpected text in SVG.");
      continue;
    }

    const closing = token.startsWith("</");
    const selfClosing = token.endsWith("/>");
    const name = /^<\/?([a-zA-Z][\w-]*)/.exec(token)![1];
    if (!svgTags.has(name)) return reject(`Unsupported SVG tag: ${name}.`);
    if (closing) {
      if (!/^<\/[a-zA-Z][\w-]*\s*>$/.test(token) || stack.pop() !== name) {
        return reject("Mismatched SVG closing tag.");
      }
      if (stack.length > 0) markup.push(`</${name}>`);
      else if (rootGroup) markup.push("</g>");
      continue;
    }

    const root = stack.length === 0;
    if (root ? name !== "svg" || viewBox !== undefined : stack.at(-1) === "title" || stack.at(-1) === "desc") {
      return reject("Unexpected SVG element.");
    }
    const attrs = new Map<string, string>();
    attribute.lastIndex = 1 + name.length;
    const end = token.length - (selfClosing ? 2 : 1);
    while (attribute.lastIndex < end && token.slice(attribute.lastIndex, end).trim()) {
      const match = attribute.exec(token);
      if (!match) return reject("Malformed or namespaced SVG attribute.");
      const key = match[1];
      const value = decodeXml(match[2] ?? match[3]).trim();
      if (key === "xmlns" && root && value === "http://www.w3.org/2000/svg") continue;
      if (!svgAttributes.has(key) || attrs.has(key) || /[\\;{}]|(?:https?|javascript|data)\s*:/i.test(value)) {
        return reject(`Unsupported SVG attribute: ${key}.`);
      }
      if (key === "id") {
        if (!idPattern.test(value) || ids.has(value)) return reject("Invalid or duplicate SVG ID.");
        ids.add(value);
      }
      if (/url\s*\(/i.test(value)) {
        const reference = referencePattern.exec(value);
        if (!reference || !localReferences.has(key)) return reject("Unsupported SVG URL.");
        references.add(reference[1]);
      }
      if (["fill", "stroke", "stop-color"].includes(key) && /^currentcolor$/i.test(value)) hasCurrentColor = true;
      attrs.set(key, value);
    }

    if (root) {
      const dimensions = attrs.has("viewBox") ? attrs.get("viewBox")!.split(/[\s,]+/).map(Number)
        : [0, 0, Number(attrs.get("width")?.replace(/px$/, "")), Number(attrs.get("height")?.replace(/px$/, ""))];
      if (dimensions.length !== 4 || !dimensions.every(Number.isFinite) || dimensions[2] <= 0 || dimensions[3] <= 0) {
        return reject("SVG requires a positive viewBox or numeric width and height.");
      }
      viewBox = dimensions.join(" ");
      const rawPar = attrs.get("preserveAspectRatio");
      if (rawPar !== undefined) {
        if (!PRESERVE_ASPECT_RATIO_RE.test(rawPar)) {
          return reject("Unsupported SVG preserveAspectRatio.");
        }
        rootPreserveAspectRatio = rawPar;
      }
      for (const key of ["viewBox", "width", "height", "version", "preserveAspectRatio", "x", "y"]) attrs.delete(key);
    }
    const properties = [...attrs].map(([key, value]) => ` ${key}="${escapeXml(value)}"`).join("");
    if (root) {
      rootGroup = !selfClosing && properties.length > 0;
      if (rootGroup) markup.push(`<g${properties}>`);
    } else {
      markup.push(`<${name}${properties}${selfClosing ? "/>" : ">"}`);
    }
    if (!selfClosing) stack.push(name);
  }

  if (viewBox === undefined || stack.length) return reject("Incomplete SVG markup.");
  if ([...references].some((id) => !ids.has(id))) return reject("SVG contains a reference to a missing local ID.");
  return {
    ok: true,
    viewBox,
    ...(rootPreserveAspectRatio ? { preserveAspectRatio: rootPreserveAspectRatio } : {}),
    innerMarkup: markup.join(""),
    hasCurrentColor,
  };
}

export function validateImagePayload(mimeType: string, bytes: Uint8Array):
  { ok: true; svg?: SafeSvg } | Rejected {
  const matches = (offset: number, signature: number[]) => signature.every((byte, index) => bytes[offset + index] === byte);
  switch (mimeType) {
    case "image/png":
      if (matches(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { ok: true };
      break;
    case "image/jpeg":
      if (matches(0, [0xff, 0xd8, 0xff])) return { ok: true };
      break;
    case "image/webp":
      if (matches(0, [0x52, 0x49, 0x46, 0x46]) && matches(8, [0x57, 0x45, 0x42, 0x50])) return { ok: true };
      break;
    case "image/svg+xml": {
      const svg = sanitizeSvgForSymbol(Buffer.from(bytes).toString("utf8"));
      return svg.ok ? { ok: true, svg } : svg;
    }
    default:
      return reject(`Unsupported image media type: ${mimeType}.`);
  }
  return reject(`Image bytes do not match ${mimeType}.`);
}

export function renderSafeCommonMark(markdown: string): string {
  const parsed = parseCommonMarkBody(markdown);
  if (parsed.error) return `<p>${escapeHtml(markdown)}</p>`;

  type Frame = { node: CommonMarkNode; tight: boolean } | string;
  const pending: Frame[] = parsed.nodes.map((node) => ({ node, tight: false })).reverse();
  const parts: string[] = [];
  while (pending.length > 0) {
    const frame = pending.pop()!;
    if (typeof frame === "string") {
      parts.push(frame);
      continue;
    }
    const { node, tight } = frame;
    const literal = escapeHtml(node.literal ?? "");
    let tag: string | undefined;
    let attributes = "";
    switch (node.type) {
      case "paragraph": tag = tight ? undefined : "p"; break;
      case "heading": tag = `h${node.level}`; break;
      case "block_quote": tag = "blockquote"; break;
      case "list":
        tag = node.listType === "ordered" ? "ol" : "ul";
        if (tag === "ol" && node.listStart !== 1) attributes = ` start="${node.listStart}"`;
        break;
      case "item": tag = "li"; break;
      case "emph": tag = "em"; break;
      case "strong": tag = "strong"; break;
      case "link":
        if (/^(https?:|mailto:)/i.test(node.destination ?? "")) {
          tag = "a";
          attributes = ` href="${escapeHtml(node.destination!)}" target="_blank" rel="noopener noreferrer"`;
          if (node.title) attributes += ` title="${escapeHtml(node.title)}"`;
        }
        break;
      case "image": parts.push(escapeHtml(commonMarkVisibleText(node.children))); continue;
      case "code": parts.push(`<code>${literal}</code>`); continue;
      case "code_block": parts.push(`<pre><code>${literal}</code></pre>`); continue;
      case "text":
      case "html_inline": parts.push(literal); continue;
      case "html_block": parts.push(`<p>${literal}</p>`); continue;
      case "softbreak": parts.push("\n"); continue;
      case "linebreak": parts.push("<br>"); continue;
      case "thematic_break": parts.push("<hr>"); continue;
    }
    if (tag) {
      parts.push(`<${tag}${attributes}>`);
      pending.push(`</${tag}>`);
    }
    const childTight = node.type === "list" ? Boolean(node.listTight) : node.type === "item" && tight;
    for (let index = node.children.length - 1; index >= 0; index -= 1) {
      pending.push({ node: node.children[index], tight: childTight });
    }
  }
  return parts.join("");
}

export function namespaceSvgIds(svg: string, prefix: string): string {
  const collectedIds = new Set<string>();

  svg.replace(SVG_TAG_OR_COMMENT_RE, (token) => {
    if (token.startsWith("<!--") || token.startsWith("</")) {
      return token;
    }
    token.replace(
      SVG_ATTR_RE,
      (_match, _ws: string, attrName: string, _eq: string, dbl?: string, sgl?: string) => {
        if (attrName === "id") {
          const val = dbl !== undefined ? dbl : sgl ?? "";
          if (val.length > 0) {
            collectedIds.add(val);
          }
        }
        return _match;
      },
    );
    return token;
  });

  if (collectedIds.size === 0) {
    return svg;
  }

  return svg.replace(SVG_TAG_OR_COMMENT_RE, (token) => {
    if (token.startsWith("<!--") || token.startsWith("</")) {
      return token;
    }
    return token.replace(
      SVG_ATTR_RE,
      (match, ws: string, attrName: string, eq: string, dbl?: string, sgl?: string) => {
        const quote = dbl !== undefined ? '"' : "'";
        const val = dbl !== undefined ? dbl : sgl ?? "";

        if (attrName === "id") {
          if (collectedIds.has(val)) {
            return `${ws}${attrName}${eq}${quote}${prefix}-${val}${quote}`;
          }
          return match;
        }

        if (attrName === "href" || attrName === "xlink:href") {
          if (val.startsWith("#")) {
            const refId = val.slice(1);
            if (collectedIds.has(refId)) {
              return `${ws}${attrName}${eq}${quote}#${prefix}-${refId}${quote}`;
            }
          }
          return match;
        }

        if (attrName === "aria-labelledby" || attrName === "aria-describedby") {
          let changed = false;
          const nextVal = val.replace(/\S+/g, (tok) => {
            if (collectedIds.has(tok)) {
              changed = true;
              return `${prefix}-${tok}`;
            }
            return tok;
          });
          return changed ? `${ws}${attrName}${eq}${quote}${nextVal}${quote}` : match;
        }

        if (
          attrName !== "data-locus-object" &&
          attrName !== "data-locus-hit" &&
          val.includes("url(")
        ) {
          let changed = false;
          const nextVal = val.replace(SVG_URL_REF_RE, (urlMatch, q: string, refId: string) => {
            if (collectedIds.has(refId)) {
              changed = true;
              return `url(${q}#${prefix}-${refId}${q})`;
            }
            return urlMatch;
          });
          return changed ? `${ws}${attrName}${eq}${quote}${nextVal}${quote}` : match;
        }

        return match;
      },
    );
  });
}

// Only interactive pages supply a custom tooltip. Preserve native titles in static exports.
export function describeInteractiveSvg(svg: string, prefix: string): string {
  let count = 0;
  let nextDescription: string | undefined;
  return svg.replace(SVG_TAG_OR_COMMENT_RE, (tag, offset: number) => {
    // Both scene and external SVG hits put a plain title immediately inside the hit shape.
    if (tag.includes(' class="ld-hit"') && svg.startsWith("<title>", offset + tag.length)
        && !tag.startsWith("<!--") && !tag.endsWith("/>") && !tag.includes("aria-describedby=")) {
      nextDescription = `ld-hint-${prefix}-${++count}`;
      return `${tag.slice(0, -1)} aria-describedby="${nextDescription}">`;
    }
    if (nextDescription) {
      const id = nextDescription;
      nextDescription = undefined;
      return `<desc id="${id}">`;
    }
    return tag.replace(/^<(\/?)title\b/i, "<$1desc");
  });
}

export function assertSafeRenderedSvg(svg: string): void {
  let sawRootSvg = false;
  let cursor = 0;
  const stack: string[] = [];

  for (const match of svg.matchAll(SVG_TAG_OR_COMMENT_RE)) {
    const start = match.index ?? 0;
    const between = svg.slice(cursor, start);
    if (between.includes("<")) {
      throw new Error("Invalid SVG markup: unexpected '<' character outside tag.");
    }
    cursor = start + match[0].length;
    const token = match[0];
    if (token.startsWith("<!--")) {
      if (token.includes("--!>")) {
        throw new Error("Invalid SVG comment.");
      }
      continue;
    }

    const closing = token.startsWith("</");
    const nameMatch = /^<\/?([A-Za-z][\w:-]*)/.exec(token);
    if (!nameMatch) {
      throw new Error("Invalid SVG tag name.");
    }
    const tag = nameMatch[1].toLowerCase();
    if (!SAFE_RENDERED_SVG_TAGS.has(tag)) {
      throw new Error(`Unsafe SVG tag refused: <${nameMatch[1]}>.`);
    }
    if (closing) {
      const strictClose = /^<\/([A-Za-z][\w:-]*)\s*>$/.exec(token);
      if (!strictClose) {
        throw new Error(`Malformed SVG closing tag: ${token}.`);
      }
      const openTag = stack.pop();
      if (openTag !== tag) {
        throw new Error(`Mismatched SVG closing tag: </${strictClose[1]}>.`);
      }
      continue;
    }
    const selfClosing = token.endsWith("/>");
    if (!selfClosing) {
      stack.push(tag);
    }
    if (tag === "svg") {
      sawRootSvg = true;
    }

    const attrSection = token.slice(nameMatch[0].length, selfClosing ? -2 : -1);
    const attrPattern = new RegExp(SVG_ATTR_RE.source, "g");
    let attrCursor = 0;
    for (const attrMatch of attrSection.matchAll(attrPattern)) {
      const attrGap = attrSection.slice(attrCursor, attrMatch.index ?? 0);
      if (attrGap.trim().length > 0) {
        throw new Error(`Malformed SVG attribute on <${nameMatch[1]}>.`);
      }
      attrCursor = (attrMatch.index ?? 0) + attrMatch[0].length;
      const attrName = attrMatch[2].toLowerCase();
      const rawValue = attrMatch[4] !== undefined ? attrMatch[4] : attrMatch[5] ?? "";
      const val = decodeXml(rawValue).trim();

      if (attrName.startsWith("on")) {
        throw new Error(`Unsafe SVG event handler refused: ${attrMatch[2]}.`);
      }
      if (attrName === "style") {
        if (/(?:\\|url\s*\(|expression\s*\(|@import)/i.test(val)) {
          throw new Error("Unsafe SVG inline style refused.");
        }
      }
      if (attrName === "href" || attrName === "xlink:href") {
        if (val.startsWith("#")) {
          continue;
        }
        if (tag === "image" && SAFE_DATA_IMAGE_RE.test(val)) {
          const comma = val.indexOf(",");
          const meta = val.slice(5, comma).toLowerCase();
          const bytes = Buffer.from(val.slice(comma + 1), "base64");
          const mime = meta.split(";")[0];
          const validated = validateImagePayload(mime, bytes);
          if (!validated.ok) {
            throw new Error(`Unsafe SVG <image> payload: ${validated.reason}`);
          }
          continue;
        }
        throw new Error(`Unsafe SVG href refused on <${nameMatch[1]}>.`);
      }
      if (attrName !== "aria-label" && /(?:javascript|vbscript)\s*:/i.test(val)) {
        throw new Error(`Unsafe URI scheme refused in SVG attribute ${attrMatch[2]}.`);
      }
      if (/url\s*\(/i.test(val) && !/^url\(\s*['"]?#[A-Za-z_][\w.-]*['"]?\s*\)$/i.test(val)) {
        throw new Error(`Non-local url() reference refused in SVG attribute ${attrMatch[2]}.`);
      }
    }
    if (attrSection.slice(attrCursor).trim().length > 0) {
      throw new Error(`Unquoted or trailing SVG attribute content on <${nameMatch[1]}>.`);
    }
  }

  if (svg.slice(cursor).includes("<") || !sawRootSvg || stack.length > 0) {
    throw new Error("Invalid SVG markup: missing root <svg> or unclosed tag.");
  }
}
