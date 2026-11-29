import type { SourceDiagnostic } from './types.js';

export class DrawSourceError extends Error {
  readonly code = 'DRAW_SOURCE_FAILED';
  constructor(public readonly diagnostics: SourceDiagnostic[]) {
    super(`Draw source failed: ${diagnostics[0]?.message ?? 'Invalid declaration.'}`);
    this.name = 'DrawSourceError';
  }
}
