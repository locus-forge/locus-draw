/**
 * The code of one line without PlantUML comments, as PlantUML 1.2026.6 reads
 * them before any directive:
 *
 * - a line whose trimmed text starts with `/'` loses everything up to the
 *   first `'/`; with no `'/` it opens a block that the first line whose
 *   trimmed text ends with `'/` closes (that line is a comment too);
 * - otherwise a line whose trimmed text ends with `'/` loses everything from
 *   the last `/'`; a `/'` in the middle of a line is text;
 * - then a line whose trimmed text starts with `'` is a comment.
 *
 * `trailing` is where a removed comment at the end of the line starts.
 */
export function stripComments(text: string, inBlock: boolean): { code: string; inBlock: boolean; trailing?: number } {
  const trimmed = text.replace(/\t/g, ' ').trim();
  if (inBlock) return { code: '', inBlock: !trimmed.endsWith("'/") };
  let code = text, trailing: number | undefined;
  if (trimmed.startsWith("/'")) {
    const end = text.indexOf("'/");
    if (end < 0) return { code: '', inBlock: true };
    code = text.slice(end + 2);
  } else if (trimmed.endsWith("'/") && text.lastIndexOf("/'") >= 0) {
    trailing = text.lastIndexOf("/'");
    code = text.slice(0, trailing);
  }
  if (code.trim().startsWith("'")) return { code: '', inBlock: false };
  return { code, inBlock: false, ...(trailing === undefined ? {} : { trailing }) };
}
