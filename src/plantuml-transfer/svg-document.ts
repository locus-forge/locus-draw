import { DrawSourceError } from '../source/errors.js';

/** One SVG element with its attributes, element children and direct character data. */
export interface SvgNode {
  readonly name: string;
  readonly attributes: Readonly<Record<string, string>>;
  readonly children: readonly SvgNode[];
  /** Direct character data of this element, entity-decoded, in document order. */
  readonly text: string;
}

const NAMED_ENTITIES: Readonly<Record<string, string>> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };

function invalid(message: string): DrawSourceError {
  return new DrawSourceError([{ code: 'TRANSFER_INVALID_SVG', path: '/svg', message, severity: 'error' }]);
}

function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[A-Za-z]+);/g, (whole, body: string) => {
    if (body[0] === '#') {
      const code = body[1] === 'x' || body[1] === 'X' ? Number.parseInt(body.slice(2), 16) : Number.parseInt(body.slice(1), 10);
      if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) throw invalid(`Invalid character reference ${whole}.`);
      return String.fromCodePoint(code);
    }
    const named = NAMED_ENTITIES[body];
    if (named === undefined) throw invalid(`Unknown entity ${whole}; PlantUML SVG uses only XML entities.`);
    return named;
  });
}

interface MutableNode { name: string; attributes: Record<string, string>; children: MutableNode[]; text: string }

/**
 * Parse the XML that PlantUML (and Graphviz through `@startdot`) writes for SVG.
 * The parser accepts elements, attributes, character data, CDATA, comments,
 * processing instructions and a DOCTYPE without an internal subset. It never
 * expands custom entities or fetches anything, so it runs the same in Node and
 * in the browser. Malformed input is refused with `TRANSFER_INVALID_SVG`.
 */
export function parseSvgDocument(source: string): SvgNode {
  const text = source.charCodeAt(0) === 0xfeff ? source.slice(1) : source;
  const stack: MutableNode[] = [];
  let root: MutableNode | undefined;
  let index = 0;
  while (index < text.length) {
    const open = text.indexOf('<', index);
    const chunk = open < 0 ? text.slice(index) : text.slice(index, open);
    if (chunk.length) {
      const parent = stack.at(-1);
      if (parent) parent.text += decodeEntities(chunk);
      else if (chunk.trim()) throw invalid('Character data outside the root element.');
    }
    if (open < 0) break;
    if (text.startsWith('<!--', open)) {
      const end = text.indexOf('-->', open + 4);
      if (end < 0) throw invalid('Unterminated comment.');
      index = end + 3;
    } else if (text.startsWith('<![CDATA[', open)) {
      const end = text.indexOf(']]>', open + 9);
      if (end < 0) throw invalid('Unterminated CDATA section.');
      const parent = stack.at(-1);
      if (!parent) throw invalid('CDATA outside the root element.');
      parent.text += text.slice(open + 9, end);
      index = end + 3;
    } else if (text.startsWith('<?', open)) {
      const end = text.indexOf('?>', open + 2);
      if (end < 0) throw invalid('Unterminated processing instruction.');
      index = end + 2;
    } else if (text.startsWith('<!DOCTYPE', open) || text.startsWith('<!doctype', open)) {
      const end = text.indexOf('>', open);
      if (end < 0) throw invalid('Unterminated DOCTYPE.');
      // An internal subset could declare entities; PlantUML and Graphviz never write one.
      if (text.slice(open, end).includes('[')) throw invalid('A DOCTYPE with an internal subset is not accepted.');
      if (root || stack.length) throw invalid('DOCTYPE after the root element.');
      index = end + 1;
    } else if (text[open + 1] === '/') {
      const end = text.indexOf('>', open);
      if (end < 0) throw invalid('Unterminated closing tag.');
      const name = text.slice(open + 2, end).trim();
      const current = stack.pop();
      if (!current || current.name !== name) throw invalid(`Closing tag </${name}> does not match <${current?.name ?? ''}>.`);
      index = end + 1;
    } else {
      const parsed = readStartTag(text, open);
      const node: MutableNode = { name: parsed.name, attributes: parsed.attributes, children: [], text: '' };
      const parent = stack.at(-1);
      if (parent) parent.children.push(node);
      else if (root) throw invalid('More than one root element.');
      else root = node;
      if (!parsed.selfClosing) stack.push(node);
      index = parsed.end;
    }
  }
  if (stack.length) throw invalid(`Unclosed element <${stack.at(-1)?.name}>.`);
  if (!root) throw invalid('No root element.');
  if (root.name !== 'svg') throw invalid(`The root element is <${root.name}>, not <svg>.`);
  return root;
}

function readStartTag(text: string, open: number): { name: string; attributes: Record<string, string>; selfClosing: boolean; end: number } {
  const nameMatch = /^[A-Za-z_][\w:.-]*/.exec(text.slice(open + 1, open + 200));
  if (!nameMatch) throw invalid(`Invalid markup at offset ${open}.`);
  const name = nameMatch[0];
  const attributes: Record<string, string> = {};
  let cursor = open + 1 + name.length;
  for (;;) {
    while (/\s/.test(text[cursor] ?? '')) cursor += 1;
    const char = text[cursor];
    if (char === undefined) throw invalid(`Unterminated tag <${name}>.`);
    if (char === '>') return { name, attributes, selfClosing: false, end: cursor + 1 };
    if (char === '/' && text[cursor + 1] === '>') return { name, attributes, selfClosing: true, end: cursor + 2 };
    const attribute = /^([A-Za-z_][\w:.-]*)\s*=\s*("([^"]*)"|'([^']*)')/.exec(text.slice(cursor));
    if (!attribute) throw invalid(`Invalid attribute in <${name}> at offset ${cursor}.`);
    const key = attribute[1]!;
    if (key in attributes) throw invalid(`Duplicate attribute ${key} in <${name}>.`);
    attributes[key] = decodeEntities(attribute[3] ?? attribute[4] ?? '');
    cursor += attribute[0].length;
  }
}
