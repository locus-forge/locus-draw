import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { PNG } from "pngjs";
function drawing(scene) {
  // Compare bindings and grouping even when Excalidraw assigns new IDs.
  const ids = new Map(scene.elements.map((element, i) => [element.id, `element-${i}`]));
  const groups = new Map();
  const groupId = id => {
    if (!groups.has(id)) groups.set(id, `group-${groups.size}`);
    return groups.get(id);
  };
  const elements = scene.elements.map(({ updated, versionNonce, ...element }) => ({
    ...element,
    id: ids.get(element.id),
    groupIds: element.groupIds?.map(groupId),
    containerId: ids.get(element.containerId) ?? element.containerId,
    frameId: ids.get(element.frameId) ?? element.frameId,
    boundElements: element.boundElements?.map(b => ({ ...b, id: ids.get(b.id) ?? b.id })) ?? element.boundElements,
  }));
  const files = Object.fromEntries(Object.entries(scene.files ?? {}).map(([id, { created, lastRetrieved, ...file }]) => [id, file]));
  return JSON.parse(JSON.stringify({ ...scene, elements, files }, (key, value) =>
    key === "elementId" ? ids.get(value) ?? value : value));
}

function matches(path, left, right) {
  if (path.endsWith(".png")) {
    const a = PNG.sync.read(left);
    const b = PNG.sync.read(right);
    return a.width === b.width && a.height === b.height && a.data.equals(b.data);
  }
  if (path.endsWith(".excalidraw")) {
    return isDeepStrictEqual(drawing(JSON.parse(left)), drawing(JSON.parse(right)));
  }
  return left.equals(right);
}

function compareExamples(root, rebuilt, filters = []) {
  const differences = [];
  const counts = { png: 0, excalidraw: 0, svg: 0 };
  for (const file of readdirSync(root, { recursive: true }).sort()) {
    const path = file.replaceAll("\\", "/");
    if (filters.length && !filters.some(f => path.startsWith(f + "/"))) continue;
    const extension = path.split(".").at(-1);
    if (!Object.hasOwn(counts, extension)) continue;
    counts[extension]++;
    if (!matches(path, readFileSync(join(root, path)), readFileSync(join(rebuilt, path)))) differences.push(path);
  }
  if (!counts.png) throw new Error("No matching previews");
  return { counts, differences };
}

export { matches, compareExamples };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [rebuilt, ...filters] = process.argv.slice(2);
  const result = compareExamples("skills/locus-draw/assets", rebuilt, filters);
  console.log(JSON.stringify(result, null, 2));
  if (result.differences.length) process.exitCode = 1;
}
