export async function resolve(specifier, context, nextResolve) {
  if (specifier.includes("graph-layout/engines")) {
    const error = new Error(`Blocked layout engine import: ${specifier}`);
    error.code = "ENGINE_IMPORT_BLOCKED";
    throw error;
  }
  return nextResolve(specifier, context);
}
