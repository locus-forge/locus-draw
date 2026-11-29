export async function resolve(specifier,context,next) {
  if(context.parentURL?.includes('/node_modules/@locus-forge/locus-draw/dist/')) {
    if(specifier.startsWith('node:') || /^(?:@excalidraw|react|vite|playwright|libavoid|@hpcc-js)/.test(specifier)
      || /(?:engines-node|engines\.js|prepare-assets)/.test(specifier))throw new Error(`Pure entry attempted runtime import: ${specifier}`);
  }
  const result=await next(specifier,context);
  if(result.url.includes('/locus-map/'))throw new Error('A Draw consumer must not resolve Map.');
  if(result.url.includes('/locus-draw/src/'))throw new Error('The installed consumer must not use checkout sources.');
  return result;
}
