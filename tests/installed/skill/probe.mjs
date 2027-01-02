import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative, resolve, isAbsolute } from 'node:path';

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
    assert.ok(/^(?:SKILL|references\/[a-z0-9/-]+)\.md$/.test(portable), file + ' -> ' + target);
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
  assert.match(file, /\.(?:md|mjs|excalidraw|png|svg)$/, file);
}
for (const name of ['assets/examples/minimal.mjs', 'assets/examples/minimal-js.png',
  'assets/examples/svg-reuse/fragment.mjs', 'assets/examples/svg-reuse/reuse.mjs']) {
  assert.ok(files.includes(join(root, name)), name);
}
const sections = ['When to use it', 'Related types', 'Minimal source', 'Limits'];
const catalogPath = 'references/composition-types/index.md';
assert.ok(main.includes(`(${catalogPath})`), 'Link the complete catalog from the installed skill.');
const catalog = await readFile(new URL(catalogPath, skill), 'utf8');
const categoryRows = [...catalog.matchAll(/^\| <a id="([a-z0-9-]+)"><\/a>([^|]+) \| ([^|]+) \| ([^|]+) \|$/gm)];
const categoryKeys = categoryRows.map(row => row[1]);
// Diagram Design categories at 1acb877 plus the two-sided roadmap tree, mind map, and timeline tree.
const expectedKeys = `architecture architecture-delta it-state flowchart sequence state er steps timeline timeline-tree git-graph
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
const declared = new Set();
for (const [, key, , , links] of categoryRows) {
  const slugs = [];
  for (const link of links.split(' · ')) {
    const [, file] = link.match(/^\[[^\]]+\]\(\.\.\/diagrams-js\/(type-[a-z0-9-]+\.md)\)$/) ?? [];
    assert.ok(file, `${key}: invalid JavaScript link ${link}`);
    slugs.push(file.slice(5, -3));
    declared.add(file);
  }
  assert.deepEqual(slugs.toSorted(), (aliases.get(key) ?? [key]).toSorted(), `${key}: wrong JavaScript example`);
}
const expectedAssets = new Map();
let installedScripts = 0;

async function regenerateScript(full, shippedScene, { args = [], minimal } = {}) {
  // A sibling of the consumer's probe resolves its installed npm package for inline snippets.
  const directory = await mkdtemp(join(dirname(fileURLToPath(import.meta.url)), '.draw-skill-js-'));
  try {
    const output = join(directory, 'generated.excalidraw');
    // The installed module must generate scenes without external tools on PATH.
    const run = {
      cwd: directory, env: { ...process.env, PATH: directory },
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
    assert.equal(generated.type, 'excalidraw', full.href);
    if (!shippedScene) return generated.elements;
    const shipped = JSON.parse(await readFile(shippedScene, 'utf8'));
    const drawing = ({ elements }) => elements.map(({ type, x, y, width, height, text, points, backgroundColor, strokeColor,
      startBinding, endBinding, strokeStyle, groupIds, endArrowhead, startArrowhead }) => ({ type, x, y, width, height, text, points, backgroundColor, strokeColor, strokeStyle, groupIds, endArrowhead, startArrowhead,
      from: startBinding?.elementId, to: endBinding?.elementId }));
    assert.deepEqual(drawing(generated), drawing(shipped), `Installed JS output differs: ${full.href}`);
    return generated.elements;
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
const starter = await regenerateScript(new URL('assets/examples/minimal.mjs', skill));
const starterLabels = starter.filter(e => e.type === 'text').map(e => e.originalText ?? e.text);
for (const label of ['Shop context', 'Customer', 'Shop', 'submits a cart (HTTPS)']) {
  assert.ok(starterLabels.includes(label), 'Missing starter label: ' + label);
}
assert.equal(starter.filter(e => e.type === 'arrow').length, 1);

const pages = (await readdir(new URL('references/diagrams-js/', skill)))
  .filter(file => file.startsWith('type-') && file.endsWith('.md'))
  .sort();
assert.deepEqual(pages, [...declared].sort(), 'Every type page must have an entry in the catalog.');
for (const file of pages) {
  const path = `references/diagrams-js/${file}`;
  const page = await readFile(new URL(path, skill), 'utf8');
  assert.deepEqual([...page.matchAll(/^## (.+)$/gm)].map(match => match[1]), sections, path);
  const slug = file.slice(5, -3);
  const asset = `assets/types/${slug}/draw-code`;
  expectedAssets.set(slug, [`${asset}.mjs`, `${asset}.png`, `${asset}.excalidraw`]);
  const minimal = page.match(/^```js\n([\s\S]*?)\n```$/m)?.[1];
  assert.ok(minimal?.trim(), `${path} needs a JavaScript example`);
  const full = new URL(`${asset}.mjs`, skill);
  const elements = await regenerateScript(full, new URL(`${asset}.excalidraw`, skill), { minimal });
  installedScripts++;
  if (slug === 'roadmap-tree') {
    const labels = elements.filter(e => e.type === 'text').map(e => e.text);
    assert.equal(new Set(labels).size, labels.length, 'Each skill appears once.');
    for (const name of ['Triage', 'Investigation', 'Query latency', 'Response', 'Update runbooks']) {
      assert.ok(labels.includes(name), 'Missing roadmap skill: ' + name);
    }
    const x = title => elements.find(e => e.type === 'text' && e.text === title).x;
    assert.ok(x('Investigation') < x('On-call skills') && x('On-call skills') < x('Response'),
      'The two groups flank the shared root.');
    const links = elements.filter(e => e.type === 'arrow');
    assert.equal(links.length, labels.length - 1);
    assert.ok(links.every(e => e.startBinding && e.endBinding && !e.startArrowhead && !e.endArrowhead),
      'All roadmap branches have two bound ends and no arrowheads.');
  }
  if (slug === 'timeline-tree') {
    const texts = elements.filter(e => e.type === 'text');
    const labels = texts.map(e => e.originalText ?? e.text);
    for (const name of [
      'Baseline v1', 'BM25 tuning', 'Dense vectors', 'Manual boosts',
      'Traffic shadow', 'Cross-encoder', 'Merge ranker', 'Release v2',
    ]) {
      assert.ok(labels.some(label => label.includes(name)), 'Missing timeline-tree milestone: ' + name);
    }
    const findText = title => texts.find(e => (e.originalText ?? e.text).includes(title));
    assert.ok(
      findText('Baseline v1').x < findText('BM25 tuning').x &&
      findText('BM25 tuning').x < findText('Merge ranker').x &&
      findText('Cross-encoder').x < findText('Merge ranker').x &&
      findText('Merge ranker').x < findText('Release v2').x,
      'Milestones advance left to right across time slices.',
    );
    assert.ok(
      findText('BM25 tuning').y < findText('Dense vectors').y &&
      findText('Dense vectors').y < findText('Manual boosts').y,
      'Parallel trial rows stack vertically in order.',
    );
    const links = elements.filter(e => e.type === 'arrow');
    assert.equal(links.length, 8, 'Every parent-child relationship in the timeline tree is drawn once.');
    assert.ok(links.every(e => e.startBinding && e.endBinding && !e.startArrowhead && !e.endArrowhead),
      'All timeline-tree edges have two bound ends and no arrowheads.');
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
}
const assetRoot = new URL('assets/types/', skill);
assert.deepEqual((await readdir(assetRoot)).sort(), [...expectedAssets.keys()].sort());
for (const [slug, artifacts] of expectedAssets) {
  const packaged = (await readdir(new URL(slug + '/', assetRoot))).map(file => `assets/types/${slug}/${file}`);
  assert.deepEqual(packaged.sort(), artifacts.sort(), `${slug}: ship only the declared JavaScript example and its outputs`);
}
for (const path of [
  'references/index.md',
  'references/explanations/index.md',
  'references/composition-types/index.md',
  'references/composition-types/c4-review.md',
  'references/composition-types/view-conventions.md',
  'references/setup/icon-catalog.md',
  'references/diagrams-js/authoring.md',
  'references/diagrams-js/layout.md',
  'references/diagrams-js/semantic-templates.md',
  'references/diagrams-js/tree-authoring.md',
  'references/diagrams-js/callouts.md',
  'references/diagrams-js/dependency-and-sequence.md',
  'references/diagrams-js/grouped-sums-and-set-overlap.md',
  'references/diagrams-js/recorded-workflow-routes.md',
  'references/diagrams-js/style.md',
  'references/diagrams-js/checks.md',
]) {
  assert.ok(reached.has(fileURLToPath(new URL(path, skill))), `Missing linked skill resource: ${path}`);
}
console.log(JSON.stringify({ skill: skill.href, lines, files: files.length, localLinks, images, scenes,
  categories: categoryKeys.length, typeReferences: pages.length, installedScripts, javascriptStarter: true }));
