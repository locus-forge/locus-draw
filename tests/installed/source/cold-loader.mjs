export async function resolve(specifier, context, nextResolve) {
  if (context.parentURL?.includes('/dist/source/') && !specifier.startsWith('./')) {
    throw new Error('Source entry must not import Map, engines, platform I/O, or another package: ' + specifier);
  }
  const result = await nextResolve(specifier, context);
  if (context.parentURL?.includes('/dist/source/') && !result.url.includes('/dist/source/')) {
    throw new Error('Source entry escaped its standalone module boundary: ' + result.url);
  }
  return result;
}
