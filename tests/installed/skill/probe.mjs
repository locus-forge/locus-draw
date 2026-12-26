import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative, resolve, isAbsolute } from 'node:path';
import { catalogIconForFile } from '@locus-forge/locus-draw/assets/browser';
import { parsePlantumlSource, printPlantumlSource, validateDiagramSource, DrawSourceError } from '@locus-forge/locus-draw/source';

// Run from a clean tarball consumer: resolution must use its installed package.
const skill = new URL(import.meta.resolve('@locus-forge/locus-draw/skill'));
const root = dirname(fileURLToPath(skill));
const main = await readFile(skill, 'utf8');
assert.match(main, /^---\nname: locus-draw\ndescription: "[^\n]+"\n---\n/);
assert.ok(main.endsWith('\n') && !main.includes('\r'));
const lines = main.split('\n').length - 1;
assert.ok(lines <= 700, `SKILL.md has ${lines} lines; the limit is 700.`);

async function filesBelow(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = resolve(directory, entry.name);
    if (entry.isDirectory()) files.push(...await filesBelow(file));
    else { assert.ok(entry.isFile(), file); files.push(file); }
  }
  return files;
}
// Images are leaf resources: check them by type instead of reading them as text.
async function checkImage(file) {
  if (file.endsWith('.png')) {
    const bytes = await readFile(file);
    assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], file);
    assert.equal(bytes.toString('latin1', 12, 16), 'IHDR', file);
    assert.ok(bytes.readUInt32BE(16) > 0 && bytes.readUInt32BE(20) > 0, file);
    return true;
  }
  if (file.endsWith('.svg')) {
    const svg = await readFile(file, 'utf8');
    assert.match(svg, /^(?:<\?xml[^>]*>\s*)?<svg[\s>]/, file);
    assert.ok(svg.trimEnd().endsWith('</svg>'), file);
    assert.doesNotMatch(svg, /<script[\s>]|(?:xlink:)?href="(?!#|data:)/i, file);
    return true;
  }
  return false;
}
const files = await filesBelow(root);
const reached = new Set([fileURLToPath(skill)]), pending = [...reached];
let localLinks = 0, images = 0, scenes = 0;
while (pending.length) {
  const file = pending.pop();
  const text = await readFile(file, 'utf8');
  assert.doesNotMatch(text, /assets\/(?:examples|types|common-cases)\/|docs\/catalog\/|\b(?:copy|open|follow|see|start with|adapt)\b[^.\n]{0,65}\b(?:starter|gallery|bundled example|comparison page|example file|example source|source, scene and PNG|runnable source|exported scene)\b/i, file);
  assert.doesNotMatch(text, /!\[[^\]]*\][(\[]|<img\s+[^>]*src\s*=/i, file);
  const targets = [
    ...text.matchAll(/!?\[[^\]\n]*\]\(<?([^\s)>]+)>?(?:\s+"[^"]*")?\)/g),
    ...text.matchAll(/^ {0,3}\[[^\]]+\]:\s*<?([^\s>]+)/gm),
    ...text.matchAll(/<a\s+[^>]*href=["']([^"']+)/gi),
  ].map(match => decodeURIComponent(match[1]));
  assert.ok(text.endsWith('\n'), file);
  assert.equal((text.match(/^```/gm) ?? []).length % 2, 0, file);
  for (const target of targets) {
    assert.doesNotMatch(target, /(?:docs\/catalog|assets\/(?:examples|types|common-cases))\/|\.(?:png|svg|excalidraw)(?:#|$)/i, file);
    if (/^https?:\/\//.test(target)) continue;
    const [resource, fragment] = target.split('#');
    const destination = resource ? resolve(dirname(file), resource) : file;
    const path = relative(root, destination);
    const portable = path.replaceAll('\\', '/');
    assert.ok(/^(?:SKILL|references\/[a-z0-9/-]+)\.md$/.test(portable) ||
      ['assets/draw-style.iuml', 'assets/locus-map.puml'].includes(portable), file + ' -> ' + target);
    assert.ok(path !== '..' && !path.startsWith('../') && !isAbsolute(path), target);
    assert.ok((await stat(destination)).isFile(), target);
    if (fragment && destination.endsWith('.md')) {
      const page = await readFile(destination, 'utf8');
      const headings = [...page.matchAll(/^#{1,6} (.+)$/gm)].map(([, heading]) =>
        heading.trim().toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, '').replaceAll(' ', '-'));
      assert.ok(headings.includes(fragment) || page.includes(`id="${fragment}"`),
        `Missing technical anchor: ${file} -> ${target}`);
    }
    localLinks++;
    if (!reached.has(destination)) { reached.add(destination); pending.push(destination); }
  }
}
assert.ok(main.includes('(references/index.md)'), 'Link the sole root reference index from SKILL.md.');
assert.ok(main.includes('(references/setup/icon-catalog.md)'), 'Link the icon catalog directly from SKILL.md.');
for (const file of files) {
  if (file.endsWith('.md')) assert.ok(reached.has(file), 'Orphan technical page ' + file);
  if (await checkImage(file)) images++;
  if (file.endsWith('.excalidraw')) {
    const scene = JSON.parse(await readFile(file, 'utf8'));
    assert.ok(scene.type === 'excalidraw' && scene.elements?.length, file);
    scenes++;
  }
  if (file.endsWith('.puml')) {
    const text = await readFile(file, 'utf8');
    for (const [, include] of text.matchAll(/^!include ([^<\n][^\n]*)$/gm)) {
      assert.ok(files.includes(resolve(dirname(file), include.trim())), file + ' -> ' + include);
    }
  }
}
for (const name of ['assets/locus-map.puml', 'assets/draw-style.iuml', 'assets/examples/c4.puml',
  'assets/examples/minimal.mjs', 'assets/examples/minimal-js.png', 'assets/common-cases/measure.mjs']) {
  assert.ok(files.includes(join(root, name)), name);
}
const profiles = new URL('./assets/examples/presentation-profiles/', skill);
for (const stem of ['editorial-v2','editorial-v3','c4-modern-v1','node-appearance']) {
  const source = parsePlantumlSource(await readFile(new URL(stem + '.puml', profiles), 'utf8')).source;
  assert.equal(source.profile, stem === 'node-appearance' ? 'editorial-v2' : stem);
  const scene = JSON.parse(await readFile(new URL(stem + '.excalidraw', profiles), 'utf8'));
  const gateLabel = scene.elements.find(e => e.id === 'lm:edge:publish:label');
  assert.equal(gateLabel?.text.replace(/\s+/gu, ' '), 'Checks pass');
  assert.match(source.relations.find(e => e.id === 'publish').details, /quality checks/);
  const iconRefs = source.nodes.filter(node => node.iconId).map(node => 'draw-icon:v1:' + node.iconId);
  assert.deepEqual(Object.keys(scene.files).sort(), [...new Set(iconRefs)].sort());
  for (const ref of iconRefs) assert.ok(scene.elements.some(e => e.type === 'image' && e.fileId === ref));
}
for (const profile of ['c4-modern-v2', 'editorial-v4']) {
  const source = parsePlantumlSource(await readFile(new URL(profile + '.puml', profiles), 'utf8')).source;
  const scene = JSON.parse(await readFile(new URL(profile + '.excalidraw', profiles), 'utf8'));
  assert.equal(source.profile, profile);
  for (const node of source.nodes.filter(node => node.iconId)) {
    const image = scene.elements.find(element => element.id === 'lm:node:' + node.id + ':icon-image');
    const ref = catalogIconForFile(image?.fileId);
    assert.equal(ref?.id, node.iconId);
    assert.match(ref.ink, /^#[0-9a-f]{6}$/);
    const svg = Buffer.from(scene.files[image.fileId].dataURL.split(',')[1], 'base64').toString('utf8');
    assert.ok(svg.includes('stroke="' + ref.ink + '"'));
  }
  const buildRole = scene.elements.find(element => element.id === 'lm:node:build:type');
  if (profile === 'c4-modern-v2') assert.equal(buildRole.text, '[Component: Node.js]');
  else assert.equal(buildRole, undefined);
}
const sections = ['When to use it', 'Related types', 'Minimal source', 'Limits'];

// Resource checks also run in consumers without PlantUML. Set LOCUS_DRAW_PLANTUML
// to require the native catalog check with a particular installation.
const configuredPlantuml = process.env.LOCUS_DRAW_PLANTUML;
const plantuml = configuredPlantuml ? resolve(configuredPlantuml) : 'plantuml';
const version = spawnSync(plantuml, ['-version'], { encoding: 'utf8', timeout: 30_000 });
const skipPlantuml = !configuredPlantuml && version.error?.code === 'ENOENT';
if (!skipPlantuml) {
  if (version.error) throw version.error;
  assert.equal(version.status, 0, version.stderr);
}
let nativeExamples = 0;
const catalogPath = 'references/composition-types/index.md';
assert.ok(main.includes(`(${catalogPath})`), 'Link the complete catalog from the installed skill.');
const catalog = await readFile(new URL(catalogPath, skill), 'utf8');
const categoryRows = [...catalog.matchAll(/^\| <a id="([a-z0-9-]+)"><\/a>([^|]+) \| ([^|]+) \| ([^|]+) \| ([^|]+) \|$/gm)];
const categoryKeys = categoryRows.map(row => row[1]);
// Diagram Design categories at 1acb877 plus the two-sided roadmap tree and the mind map.
const expectedKeys = `architecture architecture-delta it-state flowchart sequence state er steps timeline git-graph
swimlane quadrant radar polar loop nested tree roadmap-tree mind-map file-tree org-chart layers exploded axonometric-plan venn pyramid bar waterfall treemap heatmap line gantt scatter high-level process medallion
data-flow dp-integration dp-security-matrix sankey fishbone wardley kanban journey service-blueprint deployment dependency
uml-class story-map db-schema sbgn requirement-traceability event-modeling unit-grid schedule-network`.split(/\s+/);
assert.deepEqual(categoryKeys.toSorted(), expectedKeys.toSorted(), 'Catalog categories must match the source keys.');
// Preserve older example URLs where the source catalog uses a broader category.
const aliases = new Map(Object.entries({
  architecture: ['c4-context', 'c4-container', 'c4-component'],
  flowchart: ['branching-process'], state: ['state-machine'], er: ['entity-relationship'],
  tree: ['task-tree'], process: ['linear-process', 'staged-process'],
}));
const routeDirs = { plantuml: 'diagrams-plantuml', js: 'diagrams-js' };
const declared = { plantuml: new Set(), js: new Set() };
for (const [, key, , , plantumlCell, jsCell] of categoryRows) {
  assert.ok(plantumlCell !== '—' || jsCell !== '—', `${key}: missing authoring route`);
  for (const [route, cell] of [['plantuml', plantumlCell], ['js', jsCell]]) {
    if (cell === '—') continue;
    const slugs = [];
    for (const link of cell.split(' · ')) {
      const [, folder, file] = link.match(/^\[[^\]]+\]\(\.\.\/(diagrams-plantuml|diagrams-js)\/(type-[a-z0-9-]+\.md)\)$/) ?? [];
      assert.equal(folder, routeDirs[route], `${key}: invalid ${route} link ${link}`);
      slugs.push(file.slice(5, -3));
      declared[route].add(file);
    }
    assert.deepEqual(slugs.toSorted(), (aliases.get(key) ?? [key]).toSorted(), `${key}: wrong ${route} example`);
  }
}
const expectedAssets = new Map();
let typeReferences = 0;
let installedScripts = 0;

async function regenerateScript(full, shippedScene, { args = [], minimal } = {}) {
  // A sibling of the consumer's probe resolves its installed npm package for inline snippets.
  const directory = await mkdtemp(join(dirname(fileURLToPath(import.meta.url)), '.draw-skill-js-'));
  try {
    const output = join(directory, 'generated.excalidraw');
    // The JS route must work when neither Java nor PlantUML is on PATH.
    const run = {
      cwd: directory, env: { ...process.env, PATH: directory, LOCUS_DRAW_PLANTUML: join(directory, 'absent') },
      timeout: 30_000,
    };
    if (minimal) {
      execFileSync(process.execPath, ['--input-type=module'], { ...run, input: minimal });
      const files = (await readdir(directory)).filter(file => file.endsWith('.excalidraw'));
      assert.equal(files.length, 1, `The minimal example must write one scene: ${full.href}`);
      const scene = JSON.parse(await readFile(join(directory, files[0]), 'utf8'));
      assert.ok(scene.type === 'excalidraw' && scene.elements.length, full.href);
    }
    execFileSync(process.execPath, [fileURLToPath(full), ...args, output], run);
    const generated = JSON.parse(await readFile(output, 'utf8'));
    const shipped = JSON.parse(await readFile(shippedScene, 'utf8'));
    const drawing = ({ elements }) => elements.map(({ type, x, y, width, height, text, points, backgroundColor, strokeColor,
      startBinding, endBinding, strokeStyle, groupIds, endArrowhead, startArrowhead }) => ({ type, x, y, width, height, text, points, backgroundColor, strokeColor, strokeStyle, groupIds, endArrowhead, startArrowhead,
      from: startBinding?.elementId, to: endBinding?.elementId }));
    assert.equal(generated.type, 'excalidraw', full.href);
    assert.deepEqual(drawing(generated), drawing(shipped), `Installed JS output differs: ${full.href}`);
    return generated.elements;
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
for (const [route, source, fence] of [
  ['plantuml', 'plantuml.puml', 'plantuml'],
  ['js', 'draw-code.mjs', 'js'],
]) {
  const routeDir = routeDirs[route];
  const pages = (await readdir(new URL(`references/${routeDir}/`, skill)))
    .filter(file => file.startsWith('type-') && file.endsWith('.md'))
    .sort();
  assert.deepEqual(pages, [...declared[route]].sort(), `Every ${route} type page must have an entry in the catalog.`);
  typeReferences += pages.length;
  for (const file of pages) {
    assert.match(file, /^type-[a-z0-9-]+\.md$/);
    const path = `references/${routeDir}/${file}`;
    const page = await readFile(new URL(path, skill), 'utf8');
    const paired = route === 'js' ? 'plantuml' : 'js';
    if (declared[paired].has(file)) {
      assert.ok(page.includes(`(../${routeDirs[paired]}/${file})`), `Missing link to the ${paired} version of ${path}`);
    }
    assert.deepEqual([...page.matchAll(/^## (.+)$/gm)].map(match => match[1]), sections, path);
    const slug = file.slice(5, -3);
    const asset = `assets/types/${slug}/${source.split('.')[0]}`;
    const artifacts = [`assets/types/${slug}/${source}`, `${asset}.png`, `${asset}.excalidraw`];
    expectedAssets.set(slug, [...(expectedAssets.get(slug) ?? []), ...artifacts]);
    const minimal = page.split('\n```' + fence + '\n')[1]?.split('\n```')[0];
    assert.ok(minimal?.trim(), `${path} needs a ${fence} example`);
    const full = new URL(`assets/types/${slug}/${source}`, skill);
    const fullText = await readFile(full, 'utf8');
    if (route === 'js') {
      const elements = await regenerateScript(full, new URL(`${asset}.excalidraw`, skill), { minimal });
      installedScripts++;
      if (slug === 'roadmap-tree') {
        const transfer = JSON.parse(await readFile(new URL('plantuml.excalidraw', full), 'utf8'));
        const labels = rows => rows.filter(e => e.type === 'text').map(e => e.text).sort();
        assert.deepEqual(labels(elements), labels(transfer.elements), 'The two roadmaps show the same skills.');
        const x = title => elements.find(e => e.type === 'text' && e.text === title).x;
        assert.ok(x('Investigation') < x('On-call skills') && x('On-call skills') < x('Response'),
          'The two groups flank the shared root.');
        const links = elements.filter(e => e.type === 'arrow');
        assert.equal(links.length, labels(elements).length - 1);
        assert.ok(links.every(e => e.startBinding && e.endBinding && !e.startArrowhead && !e.endArrowhead),
          'All roadmap branches have two bound ends and no arrowheads.');
      }
      if (slug === 'heatmap') {
        const cells = elements.filter(e => /^cell-\d+-\d+$/.test(e.id));
        assert.equal(cells.length, 4, 'The heatmap example contains two rows and two columns.');
        const cellGroups = new Set();
        for (const cell of cells) {
          assert.equal(cell.groupIds.length, 1, 'Each heatmap cell moves with its value.');
          const [group] = cell.groupIds;
          cellGroups.add(group);
          assert.deepEqual(elements.filter(e => e.groupIds.includes(group)).map(e => e.type), ['rectangle', 'text']);
        }
        assert.equal(cellGroups.size, 4, 'Each heatmap cell is independently editable.');
      }
      if (slug === 'pyramid') {
        const extra = ['funnel.excalidraw', 'funnel.png'].map(name => `assets/types/pyramid/${name}`);
        expectedAssets.get(slug).push(...extra);
        const funnel = await regenerateScript(full, new URL(extra[0], skill), { args: ['--funnel'] });
        const widths = funnel.filter(e => /^tier-\d+$/.test(e.id)).map(e => Math.abs(e.points[2][0] - e.points[3][0]));
        assert.deepEqual(widths, [200, 140, 90, 50], 'Funnel widths encode the four stage counts.');
      }
    } else {
      for (const sample of [minimal, fullText]) {
        const kind = sample.match(/^@start([a-z]+)\n/)?.[1];
        assert.ok(kind && sample.trimEnd().endsWith(`@end${kind}`), path);
        if (!skipPlantuml) {
          const result = spawnSync(plantuml, ['--no-error-image', '-tsvg', '-pipe'], {
            cwd: new URL('.', full), input: sample, encoding: 'utf8', timeout: 30_000,
          });
          if (result.error) throw result.error;
          assert.equal(result.status, 0, `${path}: ${result.stderr}`);
          assert.match(result.stdout, /<svg\b/, path);
          if (kind === 'dot') assert.match(result.stdout, /class="graph"/, path);
          nativeExamples++;
        }
      }
    }
  }
}
const assetRoot = new URL('assets/types/', skill);
assert.deepEqual((await readdir(assetRoot)).sort(), [...expectedAssets.keys()].sort());
for (const [slug, artifacts] of expectedAssets) {
  const packaged = (await readdir(new URL(slug + '/', assetRoot))).map(file => `assets/types/${slug}/${file}`);
  assert.deepEqual(packaged.sort(), artifacts.sort(), `${slug}: ship the artifacts for each declared route`);
}
for (const path of [
  'references/index.md',
  'references/explanations/index.md',
  'references/composition-types/index.md',
  'references/composition-types/view-conventions.md',
  'references/setup/icon-catalog.md',
  'references/diagrams-js/authoring.md',
  'references/diagrams-js/layout.md',
  'references/diagrams-js/semantic-templates.md',
  'references/diagrams-js/tree-authoring.md',
  'references/diagrams-js/callouts.md',
  'references/diagrams-js/dependency-and-sequence.md',
  'references/diagrams-plantuml/authoring.md',
  'references/legacy/plantuml-macros.md',
  'references/legacy/source-schema.md',
]) {
  assert.ok(reached.has(fileURLToPath(new URL(path, skill))), `Missing linked skill resource: ${path}`);
}
const language = await readFile(new URL('references/legacy/plantuml-macros.md', skill), 'utf8');
const schema = await readFile(new URL('references/legacy/source-schema.md', skill), 'utf8');
for (const section of ['## Identity', '## Order', '## Closed tags', '## Extension reference', '## Diagnostics', '## Printing back']) {
  assert.ok(language.includes(section), section);
}
assert.ok(schema.includes('## Source diagnostics'));
const examples = [];
for (const name of ['c4', 'editorial', 'minimal', 'curved']) {
  assert.ok(files.includes(fileURLToPath(new URL(`assets/examples/${name}.png`, skill))), `Missing linked PNG for ${name}`);
  const text = await readFile(new URL(`assets/examples/${name}.puml`, skill), 'utf8');
  const parsed = parsePlantumlSource(text, { sourcePath: `${name}.puml` });
  assert.deepEqual(parsed.diagnostics, [], name);
  assert.deepEqual(validateDiagramSource(parsed.source), parsed.source, name);
  assert.deepEqual(parsePlantumlSource(printPlantumlSource(parsed.source)).source, parsed.source, name);
  examples.push({ name, nodes: parsed.source.nodes.length, relations: parsed.source.relations.length });
}
let referenceExamples = 0;
for (const [, text] of language.matchAll(/```plantuml\n([\s\S]*?)\n```/g)) {
  if (!text.startsWith('@startuml')) continue;
  const parsed = parsePlantumlSource(text);
  assert.deepEqual(parsed.diagnostics, []);
  assert.deepEqual(parsePlantumlSource(printPlantumlSource(parsed.source)).source, parsed.source);
  referenceExamples++;
}
assert.ok(referenceExamples > 0);
const minimal = await readFile(new URL('assets/examples/minimal.puml', skill), 'utf8');
for (const [text, code] of [
  [minimal.replace('@enduml', 'LM_LineShape(spline)\n@enduml'), 'LINE_SHAPE_UNSUPPORTED'],
  [minimal.replace('@enduml', 'LM_Shape("customer-shop", spline)\n@enduml'), 'INVALID_VALUE'],
  [minimal.replace('LM_Cell(shop, 1, 0)\n', ''), 'GRID_CELL_MISSING'],
  [minimal.replace('../locus-map.puml', '../private.puml'), 'PREPROCESSOR_UNSUPPORTED'],
]) {
  assert.notEqual(text, minimal, `Negative case ${code} must change the example.`);
  assert.throws(() => parsePlantumlSource(text, { sourcePath: 'negative.puml' }), error => error instanceof DrawSourceError
    && error.diagnostics.some(row => row.code === code && row.sourcePath === 'negative.puml' && row.line >= 1 && row.column >= 1));
}
console.log(JSON.stringify({ skill: skill.href, lines, files: files.length, localLinks, images, scenes,
  categories: categoryKeys.length, typeReferences, installedScripts, nativeExamples: skipPlantuml ? 'skipped: PlantUML unavailable' : nativeExamples,
  examples, referenceExamples,
  roundTrips: true, negativeCases: 4, runtimeBuild: 'not exercised by this resource probe' }));
