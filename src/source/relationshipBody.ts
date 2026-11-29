import type { RelationshipBlock, RelationshipBody } from './types.js';
import { isPlainText } from './safety.js';

/** One bounded text grammar for model admission, research coverage and the card.
 * Pi receives this same pure function from the workflow generator. */
export function parseRelationshipBody(value: unknown): RelationshipBody {
  if (typeof value !== 'string' || !value.trim() || value.length > 16_384 || !isPlainText(value)) {
    return { blocks: [], error: 'Relationship body must contain 1–16384 characters without HTML or control characters.' };
  }
  const lines = value.replace(/\r\n?/g, '\n').split('\n'), blocks: RelationshipBlock[] = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) { index += 1; continue; }
    if (line.startsWith('```')) {
      if (!['```text', '```sh'].includes(line)) return { blocks: [], error: 'Use only text or sh fenced blocks.' };
      const language = line.slice(3), content = [];
      index += 1;
      while (index < lines.length && lines[index] !== '```') content.push(lines[index++]);
      if (index === lines.length || !content.join('\n').trim()) return { blocks: [], error: 'Fenced blocks must be nonempty and closed.' };
      blocks.push({ type: 'code', language, text: content.join('\n') });
      index += 1;
    } else if (line.startsWith('## ')) {
      if (!line.slice(3).trim()) return { blocks: [], error: 'A heading must contain text.' };
      blocks.push({ type: 'heading', text: line.slice(3).trim() });
      index += 1;
    } else if (line.startsWith('- ')) {
      const items = [];
      while (index < lines.length && lines[index].startsWith('- ')) {
        const item = lines[index++].slice(2).trim();
        if (!item) return { blocks: [], error: 'A list item must contain text.' };
        items.push(item);
      }
      blocks.push({ type: 'list', items });
    } else {
      const content = [];
      while (index < lines.length && lines[index].trim() && !/^(```|## |- )/.test(lines[index])) content.push(lines[index++]);
      blocks.push({ type: 'paragraph', text: content.join('\n').trim() });
    }
  }
  return { blocks, error: null };
}
