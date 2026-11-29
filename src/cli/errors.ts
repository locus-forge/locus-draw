/** Node system errors carry a string code even when the caught value is unknown. */
export function hasErrorCode(error: unknown, ...codes: string[]): boolean {
  return error instanceof Error && "code" in error && typeof error.code === "string"
    && codes.includes(error.code);
}
