/**
 * The DOT lexicon Draw uses to identify Graphviz file attributes. The guard
 * loads this module in both a source checkout and the installed package.
 */

// Graphviz attributes that make `dot` load a file named in the diagram. With
// SERVER_NAME set (see the runner) Graphviz 15 loads none of them and says so
// only on its own stderr, which PlantUML does not pass on; Draw refuses them
// to name the read. `fontpath` sets the font directory that Graphviz builds
// without fontconfig read through libgd; SERVER_NAME does not cover it, so it
// is refused too.
interface DotToken { value: string; id: boolean; offset: number }
interface DotFileAttribute { name: string; offset: number; ambiguous?: boolean }

export const DOT_READS = new Set(['image', 'shapefile', 'imagepath', 'fontpath']);

/**
 * The first Graphviz file attribute in DOT text, read with the DOT lexicon:
 * an identifier (`[A-Za-z_\x80-…][A-Za-z_0-9\x80-…]*`), or quoted and HTML
 * strings joined with `+` in any mix, whose whole value is `image`,
 * `shapefile`, `imagepath` or `fontpath`, followed by `=` (comments may stand
 * between). Comments are skipped: `//`, `/* *\/` and `#`, which, as in the
 * Graphviz 15 lexer, runs to the end of the line wherever it stands outside a
 * string or an HTML label. `label="image=field"`,
 * `label=<image=x>` and an attribute `préimage` are not file attributes.
 *
 * @param text DOT text, without PlantUML comments
 * @returns
 *   the attribute, or with `ambiguous` input dot reads differently: an
 *   unterminated string or HTML label, or a NUL character
 */
export function dotFileAttribute(text: string): DotFileAttribute | undefined {
  const scanned = scan(text);
  return Array.isArray(scanned) ? fileAttributes(scanned)[0] : scanned;
}

/**
 * The names of all file attributes in DOT text, in order, or `['ambiguous']`
 * for input dot reads differently (see `dotFileAttribute`); for comparing with what dot parses.

 */
export function dotFileAttributeNames(text: string): string[] {
  const scanned = scan(text);
  return Array.isArray(scanned) ? fileAttributes(scanned).map(found => found.name) : ['ambiguous'];
}

/**
 * Every file attribute assignment among DOT tokens: an identifier in
 * `DOT_READS` followed by `=`.
 */
function fileAttributes(tokens: readonly DotToken[]): DotFileAttribute[] {
  return tokens.filter((token, index) => token.id && DOT_READS.has(token.value) && tokens[index + 1]?.value === '=' && !tokens[index + 1].id)
    .map(token => ({ name: token.value, offset: token.offset }));
}

/**
 * DOT text as tokens: identifiers (with joined strings as one) and single
 * characters, comments skipped; or the place of a string that never ends.
 */
function scan(text: string): DotToken[] | DotFileAttribute {
  const lineEnd = (from: number) => (text.indexOf('\n', from) < 0 ? text.length : text.indexOf('\n', from));
  const skip = (from: number) => {
    let index = from;
    for (;;) {
      if (/\s/.test(text[index] ?? '')) index += 1;
      else if (text.startsWith('//', index)) index = lineEnd(index);
      else if (text.startsWith('/*', index)) index = text.indexOf('*/', index + 2) < 0 ? text.length : text.indexOf('*/', index + 2) + 2;
      else if (text[index] === '#') index = lineEnd(index);
      else return index;
    }
  };
  // A quoted string as Graphviz 15.0.0 scans it (lib/cgraph/scan.l): `\"` is a
  // quote, `\\` is one element (so `\\"` ends the string), a backslash before a
  // line break joins the lines, and any other backslash stays.
  const quoted = (from: number) => {
    let value = '', index = from + 1;
    while (index < text.length && text[index] !== '"') {
      if (text[index] === '\\' && text[index + 1] === '"') { value += '"'; index += 2; }
      else if (text[index] === '\\' && text[index + 1] === '\\') { value += '\\\\'; index += 2; }
      else if (text[index] === '\\' && text[index + 1] === '\n') index += 2;
      else value += text[index++];
    }
    return { value, end: index + 1, closed: index < text.length };
  };
  // An HTML string: its text between the outer angle brackets, which nest.
  const html = (from: number) => {
    let depth = 0, end = from;
    for (; end < text.length; end += 1) {
      if (text[end] === '<') depth += 1;
      else if (text[end] === '>' && --depth === 0) break;
    }
    return { value: text.slice(from + 1, end), end: end + 1, closed: end < text.length };
  };
  // A quoted or HTML string at `from`; undefined when it never ends.
  const stringAt = (from: number) => {
    const part = text[from] === '"' ? quoted(from) : html(from);
    return part.closed ? part : undefined;
  };
  // A string or HTML label that never ends cannot be read the way dot reads it.
  const unterminated = (offset: number): DotFileAttribute => ({ name: 'an unterminated string or HTML label', offset, ambiguous: true });
  // Graphviz reads DOT line by line as C strings, so it drops everything from a
  // NUL to the end of its line, while this scan would read on: refuse it.
  const nul = text.indexOf('\u0000');
  if (nul >= 0) return { name: 'a NUL character', offset: nul, ambiguous: true };
  const tokens: DotToken[] = [];
  for (let index = skip(0); index < text.length; index = skip(index)) {
    const offset = index, char = text[index];
    if (char === '"' || char === '<') {
      // Quoted and HTML strings join with `+` in any mix ("font" + <path>), as in Graphviz.
      let part = stringAt(index);
      if (!part) return unterminated(offset);
      let value = part.value;
      index = part.end;
      for (let next = skip(index); text[next] === '+' && '"<'.includes(text[skip(next + 1)] ?? ' '); next = skip(index)) {
        part = stringAt(skip(next + 1));
        if (!part) return unterminated(offset);
        value += part.value;
        index = part.end;
      }
      tokens.push({ value, id: true, offset });
    } else {
      const word = /^[A-Za-z_\u0080-\uffff][A-Za-z_0-9\u0080-\uffff]*|^-?(?:\.[0-9]+|[0-9]+(?:\.[0-9]*)?)/.exec(text.slice(index))?.[0];
      tokens.push({ value: word ?? char, id: Boolean(word), offset });
      index += word ? word.length : 1;
    }
  }
  return tokens;
}
