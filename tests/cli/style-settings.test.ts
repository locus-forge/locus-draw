import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { convertPlantumlSvg, findPlantuml, renderPlantumlPages, type PlantumlExecutable } from '../../src/plantuml-transfer/index.js';
import { includeNameProblem } from '../../src/plantuml-transfer/includes.js';
import { DEFAULT_SETTINGS, findProjectRoot, readProfile, resolveSettings } from '../../src/cli/settings.js';
import { addStyle } from '../../src/cli/style.js';

// Writes pass through; a test makes one write fail part-way.
vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>();
  return { ...actual, writeFile: vi.fn(actual.writeFile) };
});

// `locus-draw settings` and `locus-draw style add`: the two profile levels, their
// errors, and the Draw style file that both PlantUML and the transfer read.
const PACKAGED_STYLE = fileURLToPath(new URL('../../skills/locus-draw/assets/draw-style.iuml', import.meta.url));
let root: string, home: string, project: string;
const write = async (path: string, text: string) => {
  await mkdir(join(path, '..'), { recursive: true });
  await writeFile(path, text);
  return path;
};
const diagnosticsOf = async (work: Promise<unknown>) => {
  try {
    await work;
  } catch (error) {
    return (error as { diagnostics?: Array<Record<string, unknown>> }).diagnostics ?? [{ message: (error as Error).message }];
  }
  return [];
};
const userProfile = () => join(home, '.locus-draw/settings.json');
const projectProfile = () => join(project, '.locus', 'locus.draw.json');

beforeEach(async () => {
  // The real path: a child process reports its working directory that way (/private/var on macOS).
  root = await realpath(await mkdtemp(join(tmpdir(), 'draw-settings-')));
  home = join(root, 'home');
  project = join(root, 'project');
  await mkdir(home, { recursive: true });
  await mkdir(join(project, '.git'), { recursive: true });
  await mkdir(join(project, 'docs/diagrams'), { recursive: true });
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('preferences profile', () => {
  it('gives the named defaults, text and plantuml, when no profile exists', async () => {
    expect(DEFAULT_SETTINGS).toEqual({ method: 'text', style: 'plantuml' });
    const settings = await resolveSettings({ start: join(project, 'docs/diagrams'), home });
    expect(settings).toEqual({
      method: { value: 'text', source: 'defaults' },
      style: { value: 'plantuml', source: 'defaults' },
      profiles: { project: { path: projectProfile(), found: false }, user: { path: userProfile(), found: false } },
    });
  });

  it('reads the user profile alone, and has no project level outside a project', async () => {
    await write(userProfile(), '{"method": "js", "style": "draw"}\n');
    const settings = await resolveSettings({ start: project, home });
    expect(settings.method).toEqual({ value: 'js', source: 'user', path: userProfile() });
    expect(settings.style).toEqual({ value: 'draw', source: 'user', path: userProfile() });
    expect(settings.profiles.project).toEqual({ path: projectProfile(), found: false });
    const outside = join(root, 'loose');
    await mkdir(outside);
    // Only when the temporary directory is not itself inside a Git checkout.
    if (!(await findProjectRoot(outside))) {
      const loose = await resolveSettings({ start: outside, home });
      expect(loose.profiles.project).toBeNull();
      expect(loose.style.source).toBe('user');
    }
  });

  it('takes each value from the project over the user and the user over the defaults', async () => {
    await write(userProfile(), '{"method": "js", "style": "draw"}');
    await write(projectProfile(), '{"style": "../styles/house.iuml"}');
    const settings = await resolveSettings({ start: join(project, 'docs/diagrams'), home });
    expect(settings.method).toEqual({ value: 'js', source: 'user', path: userProfile() });
    expect(settings.style).toEqual({ value: '../styles/house.iuml', source: 'project', path: projectProfile(), file: join(project, 'styles/house.iuml') });
    expect(settings.profiles).toEqual({ project: { path: projectProfile(), found: true }, user: { path: userProfile(), found: true } });
    await write(projectProfile(), '{}');
    expect((await resolveSettings({ start: project, home })).style.source).toBe('user');
  });

  it('uses the root profile only when the .locus profile is absent', async () => {
    const legacyPath = await write(join(project, '.locus-draw.json'), '{"method":"js","style":"styles/house.iuml"}');
    await write(userProfile(), '{"method":"text"}');
    const read = () => resolveSettings({ start: project, home });
    const legacy = await read();
    expect(legacy.method).toEqual({ value: 'js', source: 'project', path: legacyPath });
    expect(legacy.style).toEqual({
      value: 'styles/house.iuml', source: 'project', path: legacyPath, file: join(project, 'styles/house.iuml'),
    });
    expect(legacy.profiles.project).toEqual({ path: legacyPath, found: true });

    await write(projectProfile(), '{"style":"draw"}');
    const current = await read();
    expect(current.method).toEqual({ value: 'text', source: 'user', path: userProfile() });
    expect(current.style).toEqual({ value: 'draw', source: 'project', path: projectProfile() });
    expect(current.profiles.project).toEqual({ path: projectProfile(), found: true, ignoredLegacyPath: legacyPath });
    await write(legacyPath, '{');
    expect(await read()).toEqual(current);
  });

  it('can still use a root profile when .locus is a regular file', async () => {
    await write(join(project, '.locus'), 'pre-existing file');
    const path = await write(join(project, '.locus-draw.json'), '{"method":"js"}');
    expect((await resolveSettings({ start: project, home })).method).toEqual({
      value: 'js', source: 'project', path,
    });
  });

  it('finds the project root by .git, also a worktree .git file, or takes --project', async () => {
    const worktree = join(root, 'worktree');
    await write(join(worktree, '.git'), 'gitdir: elsewhere\n');
    await mkdir(join(worktree, 'a/b'), { recursive: true });
    expect(await findProjectRoot(join(worktree, 'a/b'))).toBe(worktree);
    const chosen = join(project, 'docs');
    await write(join(chosen, '.locus', 'locus.draw.json'), '{"method": "js"}');
    expect((await resolveSettings({ start: root, project: chosen, home })).method).toEqual({
      value: 'js', source: 'project', path: join(chosen, '.locus', 'locus.draw.json'),
    });
    expect(await diagnosticsOf(resolveSettings({ project: join(root, 'absent'), home }))).toEqual([
      expect.objectContaining({ code: 'CLI_ARGUMENT', path: '/project' }),
    ]);
  });

  it('refuses an invalid profile with a code, the JSON pointer and the file path', async () => {
    const cases: Array<[string, string, string]> = [
      ['{"method": "text",', 'SETTINGS_JSON', '/'],
      ['[]', 'SETTINGS_INVALID', '/'],
      ['{"method": "text", "theme": "dark"}', 'SETTINGS_INVALID', '/theme'],
      ['{"__proto__": {"method": "js"}}', 'SETTINGS_INVALID', '/__proto__'],
      // RFC 6901: `~` is written `~0` and `/` is written `~1`.
      ['{"a/b~c": 1}', 'SETTINGS_INVALID', '/a~1b~0c'],
      ['{"style": "../styles/50% zoom.iuml"}', 'SETTINGS_INVALID', '/style'],
      ['{"style": "../styles/part!1.iuml"}', 'SETTINGS_INVALID', '/style'],
      ['{"style": "../styles/two\\nlines.iuml"}', 'SETTINGS_INVALID', '/style'],
      ['{"method": "python"}', 'SETTINGS_INVALID', '/method'],
      ['{"style": "dark"}', 'SETTINGS_INVALID', '/style'],
      ['{"style": "house.puml"}', 'SETTINGS_INVALID', '/style'],
      [`{"style": ${JSON.stringify(join(root, 'house.iuml'))}}`, 'SETTINGS_INVALID', '/style'],
      ['{"style": 3}', 'SETTINGS_INVALID', '/style'],
    ];
    for (const [text, code, path] of cases) {
      await write(projectProfile(), text);
      expect(await diagnosticsOf(resolveSettings({ start: project, home })), text).toEqual([
        expect.objectContaining({ code, path, sourcePath: projectProfile(), severity: 'error' }),
      ]);
    }
    // A profile that is a link to a missing file is unreadable, not absent.
    await rm(projectProfile());
    await symlink(join(root, 'missing.json'), projectProfile());
    expect(await diagnosticsOf(resolveSettings({ start: project, home }))).toEqual([
      expect.objectContaining({ code: 'SETTINGS_UNREADABLE', sourcePath: projectProfile() }),
    ]);
    await rm(projectProfile());
    await mkdir(userProfile(), { recursive: true });
    expect(await diagnosticsOf(readProfile(userProfile()))).toEqual([
      expect.objectContaining({ code: 'SETTINGS_UNREADABLE', sourcePath: userProfile() }),
    ]);
  });
});

describe('locus-draw settings and style add', () => {
  const cli = fileURLToPath(new URL('../../src/bin/locus-draw.ts', import.meta.url));
  const loader = createRequire(import.meta.url).resolve('tsx');
  const run = (cwd: string, ...args: string[]) => spawnSync(process.execPath, ['--import', loader, cli, ...args], {
    cwd, encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home },
  });

  it('prints the effective settings as JSON and writes nothing', async () => {
    await write(userProfile(), '{"style": "draw"}');
    const before = await readdir(project, { recursive: true });
    const result = run(join(project, 'docs/diagrams'), 'settings');
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      method: { value: 'text', source: 'defaults' },
      style: { value: 'draw', source: 'user', path: userProfile() },
      profiles: { project: { path: projectProfile(), found: false } },
    });
    expect(await readdir(project, { recursive: true })).toEqual(before);
    const legacyPath = await write(join(project, '.locus-draw.json'), '{"method":"text"}');
    await write(projectProfile(), '{"method":"js"}');
    const selected = run(project, 'settings');
    expect(selected.status, selected.stderr).toBe(0);
    expect(JSON.parse(selected.stdout)).toMatchObject({
      method: { value: 'js', source: 'project', path: projectProfile() },
      profiles: { project: { path: projectProfile(), found: true, ignoredLegacyPath: legacyPath } },
    });
    await write(projectProfile(), '{"method": "javascript"}');
    const refused = run(project, 'settings');
    expect(refused.status).toBe(1);
    expect(JSON.parse(refused.stderr).diagnostics).toEqual([
      expect.objectContaining({ code: 'SETTINGS_INVALID', path: '/method', sourcePath: projectProfile() }),
    ]);
    const help = run(project, 'settings', '--help');
    expect(help.stdout).toContain('Defaults: method text, style plantuml.');
    expect(help.stdout).toContain('<project root>/.locus/locus.draw.json');
    expect(run(project, '--help').stdout).toContain('locus-draw settings [--project directory]');
  }, 60000);

  it('copies the Draw style beside the source, keeps an identical copy and refuses a different file', async () => {
    const dir = join(project, 'docs/diagrams');
    const first = run(dir, 'style', 'add', '--dir', '.');
    expect(first.status, first.stderr).toBe(0);
    expect(JSON.parse(first.stdout)).toEqual({
      file: join(dir, 'draw-style.iuml'), include: '!include draw-style.iuml', style: 'draw', from: PACKAGED_STYLE, copied: true,
    });
    expect(await readFile(join(dir, 'draw-style.iuml'), 'utf8')).toBe(readFileSync(PACKAGED_STYLE, 'utf8'));
    expect(JSON.parse(run(dir, 'style', 'add', '--dir', '.').stdout).copied).toBe(false);
    await writeFile(join(dir, 'draw-style.iuml'), "' edited\n");
    const refused = run(dir, 'style', 'add', '--dir', '.');
    expect(refused.status).toBe(1);
    expect(JSON.parse(refused.stderr).diagnostics).toEqual([expect.objectContaining({ code: 'STYLE_EXISTS' })]);
    expect(await readFile(join(dir, 'draw-style.iuml'), 'utf8')).toBe("' edited\n");
    for (const args of [['style'], ['style', 'remove', '--dir', '.'], ['style', 'add'], ['style', 'add', '--dir', 'absent']]) {
      const wrong = run(dir, ...args);
      expect(wrong.status, args.join(' ')).toBe(1);
      expect(JSON.parse(wrong.stderr).diagnostics[0].code).toBe('CLI_ARGUMENT');
    }
  }, 60000);

  it('copies the own .iuml a profile names, by its own name, and refuses a missing one', async () => {
    const dir = join(project, 'docs/diagrams');
    await write(userProfile(), '{"style": "house.iuml"}');
    expect(await diagnosticsOf(addStyle({ dir, home }))).toEqual([
      expect.objectContaining({ code: 'STYLE_MISSING', sourcePath: userProfile() }),
    ]);
    await write(join(home, '.locus-draw/house.iuml'), 'skinparam shadowing false\n');
    expect(await addStyle({ dir, home })).toEqual({
      file: join(dir, 'house.iuml'), include: '!include house.iuml', style: 'house.iuml', from: join(home, '.locus-draw/house.iuml'), copied: true,
    });
    // The project profile takes precedence; `plantuml` still copies the Draw style, since the command asks for one.
    await write(projectProfile(), '{"style": "plantuml"}');
    expect(await addStyle({ dir, home })).toMatchObject({ file: join(dir, 'draw-style.iuml'), style: 'draw', copied: true });
  });

  it('refuses a --dir that is a symbolic link and writes nothing through it', async () => {
    const other = join(root, 'other');
    await mkdir(other);
    await symlink(other, join(project, 'alias'));
    const refused = run(project, 'style', 'add', '--dir', 'alias');
    expect(refused.status).toBe(1);
    expect(JSON.parse(refused.stderr).diagnostics).toEqual([expect.objectContaining({ code: 'STYLE_LINK', path: '/dir' })]);
    expect(await readdir(other)).toEqual([]);
    // A link higher up the path is resolved first: the printed file is where the copy lands.
    await mkdir(join(other, 'sub'));
    expect(await addStyle({ dir: join(project, 'alias/sub'), home })).toMatchObject({ file: join(other, 'sub/draw-style.iuml'), copied: true });
    expect(await readdir(join(other, 'sub'))).toEqual(['draw-style.iuml']);
  }, 60000);

  it('leaves no partial copy when the write fails, and one copy after concurrent runs', async () => {
    const dir = join(project, 'docs/diagrams');
    const actual = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises');
    vi.mocked(writeFile).mockImplementationOnce(async (path, data) => {
      await actual.writeFile(path as string, (data as Buffer).subarray(0, 100));
      throw Object.assign(new Error('EFBIG: file too large'), { code: 'EFBIG' });
    });
    expect(await diagnosticsOf(addStyle({ dir, home }))).toEqual([expect.objectContaining({ message: 'EFBIG: file too large' })]);
    expect(await readdir(dir)).toEqual([]);
    const runs = await Promise.all(Array.from({ length: 12 }, () => addStyle({ dir, home })));
    expect(runs.filter(result => result.copied)).toHaveLength(1);
    expect(await readdir(dir)).toEqual(['draw-style.iuml']);
    expect(await readFile(join(dir, 'draw-style.iuml'), 'utf8')).toBe(readFileSync(PACKAGED_STYLE, 'utf8'));
  });

  it('copies an own style whose name is 220 bytes long or at the 255-byte file name limit', async () => {
    const dir = join(project, 'docs/diagrams');
    for (const length of [220, 255]) {
      const name = `${'s'.repeat(length - '.iuml'.length)}.iuml`;
      await write(join(project, 'styles', name), 'skinparam shadowing false\n');
      await write(projectProfile(), JSON.stringify({ style: `../styles/${name}` }));
      expect(await addStyle({ dir, home }), String(length)).toMatchObject({ file: join(dir, name), include: `!include ${name}`, copied: true });
    }
    expect((await readdir(dir)).map(name => name.length).sort()).toEqual([220, 255]);
  });

  it('prints only include lines that PlantUML and the transfer read alike', async () => {
    for (const name of ['draw-style.iuml', 'team colors.iuml', "it's.iuml", 'a(b).iuml']) expect(includeNameProblem(name), name).toBeUndefined();
    for (const name of ['50% zoom.iuml', '$x.iuml', 'part!1.iuml', ' lead.iuml', 'trail.iuml ', '"q.iuml"', 'two\nlines.iuml', 'http://x.iuml', '<C4/x.iuml>'])
      expect(includeNameProblem(name), name).toBeTypeOf('string');
    await write(projectProfile(), '{"style": "../styles/50% zoom.iuml"}');
    await write(join(project, 'styles/50% zoom.iuml'), 'skinparam shadowing false\n');
    expect(await diagnosticsOf(addStyle({ dir: join(project, 'docs/diagrams'), home }))).toEqual([
      expect.objectContaining({ code: 'SETTINGS_INVALID', path: '/style', sourcePath: projectProfile() }),
    ]);
    expect(await readdir(join(project, 'docs/diagrams'))).toEqual([]);
  });
});

// Live PlantUML: the style reaches native PlantUML and the transfer alike.
let plantuml: PlantumlExecutable | undefined;
try {
  plantuml = await findPlantuml();
} catch {
  plantuml = undefined;
}
describe.skipIf(!plantuml)(plantuml ? `Draw style with live PlantUML ${plantuml.version}` : 'Draw style: skipped, no plantuml executable on PATH or in LOCUS_DRAW_PLANTUML', () => {
  const sources: Record<string, string> = {
    graph: '@startuml\n!include draw-style.iuml\ntitle Scope\nrectangle "Release" as release\nrectangle "Rollout" as rollout\nrelease --> rollout : starts\n@enduml\n',
    sequence: '@startuml\n!include draw-style.iuml\nparticipant "Client" as client\nparticipant "API" as api\nclient -> api : Reserve\n@enduml\n',
    activity: '@startuml\n!include draw-style.iuml\n|Employee|\nstart\n:Submit claim;\n|Manager|\n:Review claim;\nstop\n@enduml\n',
    c4: '@startuml\n!include <C4/C4_Container>\n!include draw-style.iuml\nContainer(api, "API", "Node.js")\nContainerDb(store, "Store", "SQL")\nRel(api, store, "Writes")\n@enduml\n',
  };

  it('gives native PlantUML and the transferred scene the style colours, widths and corners', async () => {
    const dir = join(project, 'docs/diagrams');
    await addStyle({ dir, home });
    for (const [name, text] of Object.entries(sources)) {
      const source = await write(join(dir, `${name}.puml`), text);
      const native = spawnSync(plantuml!.path, ['-tsvg', source], { encoding: 'utf8' });
      expect(native.status, `${name}: ${native.stderr}`).toBe(0);
      const nativeSvg = await readFile(join(dir, `${name}.svg`), 'utf8');
      const rendered = await renderPlantumlPages(source, { plantuml: plantuml! });
      const elements = convertPlantumlSvg(rendered.pages[0]!.svg).elements;
      const [fill, stroke] = name === 'c4' ? ['#DBEAFE', '#5B8DB8'] : ['#D9E8FA', '#4B6F99'];
      expect(nativeSvg, name).toContain(`fill="${fill}"`);
      expect(nativeSvg, name).toContain(`stroke:${stroke};stroke-width:1.4;`);
      const box = elements.find(element => element.type === 'rectangle' && element.backgroundColor === fill && element.strokeColor === stroke);
      expect(box, name).toMatchObject({ strokeWidth: 1.4, roundness: { type: 3, value: 8 } });
      expect(elements.some(element => element.type === 'arrow' && element.strokeColor === '#52647A'), name).toBe(true);
      const label = { graph: 'Release', sequence: 'Client', activity: 'Submit claim', c4: 'API' }[name]!;
      expect(elements.find(element => element.type === 'text' && element.text === label), name).toMatchObject({ fontFamily: 2 });
    }
  }, 120000);

  it('gives C4_Sequence black labels, gray arrows/lifelines, circled numbering across Rel_Back, and unbroken newline [techn] tags', async () => {
    const dir = join(project, 'docs/diagrams');
    await addStyle({ dir, home });
    const source = await write(join(dir, 'workflow.puml'), [
      '@startuml',
      '!include <C4/C4_Sequence>',
      '!include draw-style.iuml',
      'SHOW_INDEX()',
      'Container(lead, "Lead", "Sonnet")',
      'Container(worker, "Worker", "Haiku")',
      'Container(wiki, "Wiki Store", "Managed")',
      'Rel(lead, worker, "step.parallel(25): extract facts", "withRetry x1")',
      'Rel(worker, wiki, "Cross-read wiki and raw batches", "9 resolved / 1 unres / 303 open")',
      'Rel_Back(lead, worker, "index_entries", "JSON")',
      '@enduml',
      '',
    ].join('\n'));
    const rendered = await renderPlantumlPages(source, { plantuml: plantuml! });
    const elements = convertPlantumlSvg(rendered.pages[0]!.svg).elements;
    const arrows = elements.filter(element => element.type === 'arrow');
    expect(arrows.length).toBe(3);
    expect(arrows.every(arrow => arrow.strokeColor === '#52647A')).toBe(true);

    const participantTexts = new Set(['«container»', 'Lead', 'Worker', 'Wiki Store', '[Sonnet]', '[Haiku]', '[Managed]']);
    const labels = elements
      .filter(element => element.type === 'text' && !participantTexts.has(String(element.text)))
      .map(element => ({ text: String(element.text).replace(/\u00a0/g, ' '), color: element.strokeColor }));
    expect(labels.length).toBeGreaterThan(0);
    expect(labels.every(item => item.color === '#000000')).toBe(true);
    expect(labels.some(item => item.text.startsWith('① step.parallel(25): extract'))).toBe(true);
    expect(labels.some(item => item.text === '[withRetry x1]')).toBe(true);
    expect(labels.some(item => item.text === '[9 resolved / 1 unres / 303 open]')).toBe(true);
    expect(labels.some(item => item.text === '③ index_entries')).toBe(true);
    expect(labels.some(item => item.text === '[JSON]')).toBe(true);
  }, 60000);

  it('includes an own style whose name has a space, natively and in the transfer', async () => {
    const dir = join(project, 'docs/diagrams');
    await write(projectProfile(), '{"style": "../styles/team colors.iuml"}');
    await write(join(project, 'styles/team colors.iuml'), '<style>\nroot {\n  LineColor #AA3300\n}\n</style>\n');
    const added = await addStyle({ dir, home });
    expect(added).toMatchObject({ include: '!include team colors.iuml', copied: true });
    const source = await write(join(dir, 'own.puml'), `@startuml\n${added.include}\nrectangle "Release" as release\n@enduml\n`);
    expect(spawnSync(plantuml!.path, ['-tsvg', source], { encoding: 'utf8' }).status).toBe(0);
    expect(await readFile(join(dir, 'own.svg'), 'utf8')).toContain('stroke:#AA3300');
    const rendered = await renderPlantumlPages(source, { plantuml: plantuml! });
    expect(convertPlantumlSvg(rendered.pages[0]!.svg).elements.some(element => element.strokeColor === '#AA3300')).toBe(true);
  }, 60000);

  it('cannot be included in a DOT source, natively or in the transfer', async () => {
    const dir = join(project, 'docs/diagrams');
    await addStyle({ dir, home });
    const source = await write(join(dir, 'graph.puml'), '@startdot\n!include draw-style.iuml\ndigraph g { a -> b }\n@enddot\n');
    expect(spawnSync(plantuml!.path, ['-tsvg', source], { encoding: 'utf8' }).status).not.toBe(0);
    expect(await diagnosticsOf(renderPlantumlPages(source, { plantuml: plantuml! }))).toEqual([
      expect.objectContaining({ code: 'PLANTUML_FAILED' }),
    ]);
  }, 60000);
});
