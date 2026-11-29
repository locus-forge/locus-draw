import type { SourceDiagnostic } from './types.js';
import { isPlainText, isPortablePath } from './safety.js';

const INVISIBLE = /[\u200b-\u200f\u202a-\u202e\u2060\u2063\u2066-\u2069\ufeff]/u;
const WITHOUT_VISIBLE = /[\s\u200b-\u200f\u202a-\u202e\u2060\u2063\u2066-\u2069\ufeff]/gu;

/** Shared item-level citation boundary for source and canonical model admission. */
export function citationDiagnostics(value: unknown): Pick<SourceDiagnostic, 'code' | 'message'>[] {
  if (typeof value !== 'string' || !value.trim() || value.length > 1_024) return [{
    code: 'INVALID_SOURCE_CITATION', message: 'Source citation must contain 1–1024 characters.',
  }];
  if (!isPlainText(value)) return [{
    code: 'INVALID_TEXT', message: 'Source citation must be plain visible text without markup or control characters.',
  }];
  if (INVISIBLE.test(value) || !value.replace(WITHOUT_VISIBLE, '').length) return [{
    code: 'INVISIBLE_TEXT', message: 'Source citation must not contain invisible separators, bidi controls, or invisible-only filler.',
  }];
  const match = value.match(/^(.*?)(?::(\d+)(?:-(\d+))?)?$/u), sourcePath = match?.[1];
  const diagnostics = [];
  if (!sourcePath || !isPortablePath(sourcePath)) diagnostics.push({
    code: 'UNSAFE_PATH', message: 'Source citation must use a portable relative path, optionally followed by :line or :start-end.',
  });
  if (match?.[2]) {
    const start = Number(match[2]), end = Number(match[3] ?? match[2]);
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 1 || end < start || end > 10_000_000) diagnostics.push({
      code: 'INVALID_RANGE', message: 'Source citation line range is invalid.',
    });
  }
  return diagnostics;
}
