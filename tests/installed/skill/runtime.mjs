import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir, copyFile, access } from 'node:fs/promises';
import { resolve, join, dirname } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { parsePlantumlSource, parseDiagramSourceText } from '@locus-forge/locus-draw/source';

// Run beside probe.mjs in a fresh installed consumer, with a real Chromium path.
const chromium = process.env.CHROMIUM_PATH;
assert.ok(chromium, 'Set CHROMIUM_PATH to an installed Chromium executable.');
const skill = new URL(import.meta.resolve('@locus-forge/locus-draw/skill'));
// Excalidraw is bundled into the prebuilt export page, not installed with Draw;
// the page's manifest names the renderer version every build must report.
const drawRoot = dirname(fileURLToPath(import.meta.resolve('@locus-forge/locus-draw/package.json')));
const client = JSON.parse(await readFile(join(drawRoot, 'dist/standalone-client/draw-client.json'), 'utf8'));
const renderer = { version: client.excalidraw };
const evidence = resolve('runtime-evidence');
await mkdir(evidence);
const input = join(evidence, 'input');
await mkdir(input);
await copyFile(new URL('assets/locus-map.puml', skill), join(evidence, 'locus-map.puml'));
const run = promisify(execFile), observations = [];
async function command(name, args, expectedCode) {
  let result;
  try { result = { ...await run('npx', ['--no-install', 'locus-draw', ...args], { timeout: 120000, maxBuffer: 2_000_000 }), code: 0 }; }
  catch (error) { result = error; }
  await writeFile(join(evidence, name + '.stdout.txt'), result.stdout ?? '');
  await writeFile(join(evidence, name + '.stderr.txt'), result.stderr ?? '');
  assert.equal(result.code, expectedCode, `${name}: ${result.stderr}`);
  const data = JSON.parse((expectedCode === 0 ? result.stdout : result.stderr).trim());
  observations.push({ name, operation: args[0], exitCode: result.code, result: data });
  return data;
}
for (const name of ['c4', 'editorial', 'minimal', 'curved']) {
  const file = join(input, name + '.puml');
  await copyFile(new URL(`assets/examples/${name}.puml`, skill), file);
  const source = parsePlantumlSource(await readFile(file, 'utf8')).source;
  const compiled = join(evidence, name + '.map.json');
  await command(name + '-compile', ['compile', '--source', file, '--out', compiled], 0);
  assert.deepEqual(parseDiagramSourceText(await readFile(compiled, 'utf8')), source);
  const out = join(evidence, name);
  await command(name + '-build', ['build', '--source', file, '--out-dir', out, '--chromium', chromium, '--mode', 'legacy'], 0);
  const scene = JSON.parse(await readFile(join(out, source.id + '.excalidraw'), 'utf8'));
  const report = JSON.parse(await readFile(join(out, 'diagnostics.json'), 'utf8'));
  assert.equal(scene.type, 'excalidraw');
  assert.equal(report.checks.officialScene, true);
  assert.equal(report.checks.officialRestore, true);
  assert.equal(report.checks.rendererVersion, renderer.version);
  assert.equal(scene.elements.length, report.checks.elements);
  assert.equal(report.diagnostics.filter(item => item.severity === 'error').length, 0);
  assert.deepEqual(JSON.parse(await readFile(join(out, 'source.map.json'), 'utf8')), source);
  const png = await readFile(join(out, source.id + '.png'));
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(png.length, report.checks.pngBytes);
  observations.push({ name: name + '-artifacts', elements: scene.elements.length, warnings: report.diagnostics,
    width: png.readUInt32BE(16), height: png.readUInt32BE(20), png: join(out, source.id + '.png') });
}
// The default transfer needs an installed PlantUML; CI has none, so this probe names its skip.
const plantuml = process.env.LOCUS_DRAW_PLANTUML
  ?? await run('sh', ['-c', 'command -v plantuml']).then(result => result.stdout.trim(), () => '');
if (plantuml) {
  const file = join(input, 'transfer.puml'), out = join(evidence, 'transfer');
  await writeFile(file, '@startuml\nactor Customer\nparticipant Shop\nCustomer -> Shop : orders\nnewpage\nShop -> Customer : confirms\n@enduml\n');
  const result = await command('transfer-build', ['build', '--source', file, '--out-dir', out, '--chromium', chromium, '--plantuml', plantuml], 0);
  const report = JSON.parse(await readFile(join(out, 'diagnostics.json'), 'utf8'));
  assert.equal(report.checks.mode, 'transfer');
  assert.equal(report.checks.rendererVersion, renderer.version);
  assert.match(report.checks.plantumlVersion, /^\d+\.\d+\.\d+/);
  assert.deepEqual(result.pages.map(page => [page.scene, page.png]),
    [['transfer.excalidraw', 'transfer.png'], ['transfer_001.excalidraw', 'transfer_001.png']]);
  for (const page of report.checks.pages) {
    const scene = JSON.parse(await readFile(join(out, page.scene), 'utf8'));
    const png = await readFile(join(out, page.png));
    assert.equal(scene.type, 'excalidraw');
    assert.equal(scene.elements.length, page.elements);
    assert.ok(scene.elements.some(element => element.type === 'arrow' && element.startBinding && element.endBinding));
    assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    assert.equal(png.length, page.pngBytes);
  }
  const missing = join(evidence, 'transfer-missing-plantuml');
  const refusal = await command('transfer-missing-plantuml', ['build', '--source', file, '--out-dir', missing, '--chromium', chromium, '--plantuml', join(evidence, 'absent-plantuml')], 1);
  assert.ok(refusal.diagnostics.some(item => item.code === 'PLANTUML_REQUIRED'));
  await assert.rejects(access(missing), { code: 'ENOENT' });
} else observations.push({ name: 'transfer-build', skipped: 'No PlantUML in LOCUS_DRAW_PLANTUML or on PATH.' });
const starter = join(input, 'minimal.mjs');
const starterOutput = join(evidence, 'minimal-js.excalidraw');
await copyFile(new URL('assets/examples/minimal.mjs', skill), starter);
await run(process.execPath, [starter, starterOutput], { timeout: 30_000 });
const starterScene = JSON.parse(await readFile(starterOutput, 'utf8'));
assert.equal(starterScene.type, 'excalidraw');
const starterLabels = starterScene.elements
  .filter(element => element.type === 'text')
  .map(element => element.originalText ?? element.text);
for (const label of ['Shop context', 'Customer', 'Shop', 'submits a cart (HTTPS)']) {
  assert.ok(starterLabels.includes(label), `JS starter scene is missing label: ${label}`);
}
assert.equal(starterScene.elements.filter(element => element.type === 'arrow').length, 1);
observations.push({ name: 'minimal-js', output: starterOutput, labels: starterLabels });

const minimal = join(input, 'minimal.puml');
const text = await readFile(minimal, 'utf8');
const cases = [
  ['duplicate-relation', text.replace('@enduml', 'Rel(customer, shop, "retries checkout")\n@enduml'), 'RELATION_ID_REQUIRED'],
  ['unsupported-curve', text.replace('@enduml', 'LM_LineShape(spline)\n@enduml'), 'LINE_SHAPE_UNSUPPORTED'],
  ['unsupported-include', text.replace('../locus-map.puml', '../private.puml'), 'PREPROCESSOR_UNSUPPORTED'],
];
for (const [name, candidate, code] of cases) {
  assert.notEqual(candidate, text, `Negative case ${name} must change the example text.`);
  const file = join(input, name + '.puml'), output = join(evidence, name + '.map.json');
  await writeFile(file, candidate);
  const error = await command(name, ['compile', '--source', file, '--out', output], 1);
  assert.ok(error.diagnostics.some(item => item.code === code && item.line >= 1 && item.column >= 1));
  await assert.rejects(access(output), { code: 'ENOENT' });
}
for (const [name, flags, code] of [
  ['missing-browser', ['--chromium', join(evidence, 'absent-browser')], 'BROWSER_REQUIRED'],
  ['invalid-timeout', ['--chromium', chromium, '--timeout', '0'], 'BROWSER_TIMEOUT'],
  ['unknown-option', ['--unknown', 'value'], 'CLI_ARGUMENT'],
]) {
  const output = join(evidence, name);
  const error = await command(name, ['build', '--source', minimal, '--out-dir', output, ...flags, '--mode', 'legacy'], 1);
  assert.ok(error.diagnostics.some(item => item.code === code));
  await assert.rejects(access(output), { code: 'ENOENT' });
}
const compiled = join(evidence, 'minimal.map.json');
const before = JSON.parse(await readFile(compiled, 'utf8'));
assert.match((await command('existing-compile', ['compile', '--source', minimal, '--out', compiled], 1)).error, /EEXIST/);
assert.deepEqual(JSON.parse(await readFile(compiled, 'utf8')), before);
const existing = join(evidence, 'minimal'), document = join(existing, 'shop-context.excalidraw');
const saved = JSON.parse(await readFile(document, 'utf8'));
const refusal = await command('existing-build', ['build', '--source', minimal, '--out-dir', existing, '--chromium', chromium, '--mode', 'legacy'], 1);
assert.ok(refusal.diagnostics.some(item => item.code === 'OUTPUT_EXISTS'));
assert.deepEqual(JSON.parse(await readFile(document, 'utf8')), saved);
await writeFile(join(evidence, 'results.json'), JSON.stringify({ observations, visualInspection: 'required separately' }, null, 2) + '\n');
const builds = observations.filter(item => item.operation === 'build' && item.exitCode === 0).length;
const compiles = observations.filter(item => item.operation === 'compile' && item.exitCode === 0).length;
const negativeCases = observations.filter(item => item.exitCode === 1).length;
console.log(JSON.stringify({ evidence, builds, compiles, negativeCases, officialRenderer: renderer.version, javascriptStarter: true, visualInspection: 'required separately' }));
