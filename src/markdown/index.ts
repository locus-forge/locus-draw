import { Parser } from 'commonmark';
import { isMarkdownText } from '../source/safety.js';

/** A detached parser result, never a replacement for the saved Markdown source. */
export interface CommonMarkNode {
  type: 'document' | 'paragraph' | 'heading' | 'block_quote' | 'list' | 'item' | 'thematic_break'
    | 'text' | 'emph' | 'strong' | 'code' | 'code_block' | 'softbreak' | 'linebreak'
    | 'link' | 'image' | 'html_inline' | 'html_block';
  children: CommonMarkNode[];
  literal?: string;
  destination?: string;
  title?: string;
  info?: string;
  level?: number;
  listType?: 'bullet' | 'ordered';
  listStart?: number;
  listTight?: boolean;
}
export interface CommonMarkBody { nodes: CommonMarkNode[]; error: string | null }

/** Syntax belongs to CommonMark; only the product's text quota/hygiene can refuse input. */
export function parseCommonMarkBody(value: unknown): CommonMarkBody {
  if (!isMarkdownText(value) || value.length > 16_384) {
    return { nodes: [], error: 'CommonMark body must contain at most 16384 characters without control characters.' };
  }
  const document = new Parser({ smart: false }).parse(value);
  const root: CommonMarkNode = { type: 'document', children: [] }, parents = [root];
  const walker = document.walker();
  let step;
  // Iterative traversal also handles deeply nested, bounded user text.
  while ((step = walker.next())) {
    const node = step.node;
    if (node === document) continue;
    if (!step.entering) { parents.pop(); continue; }
    const result: CommonMarkNode = { type: node.type as CommonMarkNode['type'], children: [] };
    if (node.literal !== null) result.literal = node.literal;
    if (node.type === 'link' || node.type === 'image') {
      result.destination = node.destination ?? '';
      result.title = node.title ?? '';
    }
    if (node.type === 'heading') result.level = node.level;
    if (node.type === 'code_block') result.info = node.info ?? '';
    if (node.type === 'list') {
      result.listType = node.listType;
      if (node.listType === 'ordered') result.listStart = node.listStart;
      result.listTight = node.listTight;
    }
    parents.at(-1)!.children.push(result);
    if (node.isContainer) parents.push(result);
  }
  return { nodes: root.children, error: null };
}

/** Text shown by a safe AST renderer; image alt is its accessible text, not its pixels. */
export function commonMarkVisibleText(nodes: readonly CommonMarkNode[]): string {
  const pending: ({ node: CommonMarkNode; tight: boolean } | number)[] = nodes.map(node => ({ node, tight: false })).reverse();
  const parts: (string | number)[] = [];
  while (pending.length) {
    const frame = pending.pop()!;
    if (typeof frame === 'number') { parts.push(frame); continue; }
    const { node, tight } = frame;
    // Match the renderer's omitted paragraph wrappers in tight lists. Adjacent
    // block boundaries require the largest break, rather than adding together.
    const breaks = node.type === 'paragraph' ? (tight ? 0 : 2)
      : ['heading', 'block_quote', 'list', 'item', 'thematic_break', 'code_block', 'html_block'].includes(node.type) ? 1 : 0;
    if (breaks) { parts.push(breaks); pending.push(breaks); }
    if (node.type === 'softbreak') parts.push(' ');
    else if (node.type === 'linebreak') parts.push('\n');
    else if (node.literal !== undefined) parts.push(node.literal);
    else {
      const childTight = node.type === 'list' ? Boolean(node.listTight) : node.type === 'item' && tight;
      for (let index = node.children.length - 1; index >= 0; index -= 1)
        pending.push({ node: node.children[index], tight: childTight });
    }
  }
  const text: string[] = [];
  let breaks = 0;
  for (const part of parts) {
    if (typeof part === 'number') breaks = Math.max(breaks, part);
    else if (part) {
      if (text.length && breaks) text.push('\n'.repeat(breaks));
      breaks = 0;
      text.push(part);
    }
  }
  return text.join('');
}
