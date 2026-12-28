import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readdir, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, findProjectRoot, readProfile, resolveBuildStyle, resolveSettings, resolveSettingsSync } from '../../src/cli/settings.js';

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
  it('uses JavaScript and default styling when no profile exists', async () => {
    expect(DEFAULT_SETTINGS).toEqual({ method: 'js', style: 'default' });
    const settings = await resolveSettings({ start: join(project, 'docs/diagrams'), home });
    expect(settings).toEqual({
      method: { value: 'js', source: 'defaults' },
      style: { value: 'default', source: 'defaults' },
      profiles: { project: { path: projectProfile(), found: false }, user: { path: userProfile(), found: false } },
    });
  });

  it('reads the user profile alone, and has no project level outside a project', async () => {
    await write(userProfile(), '{"method": "js", "style": "handwritten"}\n');
    const settings = await resolveSettings({ start: project, home });
    expect(settings.method).toEqual({ value: 'js', source: 'user', path: userProfile() });
    expect(settings.style).toEqual({ value: 'handwritten', source: 'user', path: userProfile() });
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
    await write(userProfile(), '{"method": "js", "style": "handwritten"}');
    await write(projectProfile(), '{"style": "default"}');
    const settings = await resolveSettings({ start: join(project, 'docs/diagrams'), home });
    expect(settings.method).toEqual({ value: 'js', source: 'user', path: userProfile() });
    expect(settings.style).toEqual({ value: 'default', source: 'project', path: projectProfile() });
    expect(settings.profiles).toEqual({ project: { path: projectProfile(), found: true }, user: { path: userProfile(), found: true } });
    await write(projectProfile(), '{}');
    expect((await resolveSettings({ start: project, home })).style.source).toBe('user');
  });

  it('uses the root profile only when the .locus profile is absent', async () => {
    const legacyPath = await write(join(project, '.locus-draw.json'), '{"method":"js","style":"default"}');
    await write(userProfile(), '{"method":"js"}');
    const read = () => resolveSettings({ start: project, home });
    const legacy = await read();
    expect(legacy.method).toEqual({ value: 'js', source: 'project', path: legacyPath });
    expect(legacy.style).toEqual({
      value: 'default', source: 'project', path: legacyPath,
    });
    expect(legacy.profiles.project).toEqual({ path: legacyPath, found: true });

    await write(projectProfile(), '{"style":"handwritten"}');
    const current = await read();
    expect(current.method).toEqual({ value: 'js', source: 'user', path: userProfile() });
    expect(current.style).toEqual({ value: 'handwritten', source: 'project', path: projectProfile() });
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

  it('preserves configured assets and libraries from older profiles without loading their style files', async () => {
    const profile = {
      method: 'text', style: '../missing/style.iuml',
      assetPacks: [{ name: 'home', path: './icons' }], libraries: [{ name: 'ui', path: 'ui.mjs' }],
    };
    await write(projectProfile(), JSON.stringify(profile));
    const settings = await resolveSettings({ start: project, home });
    expect(settings).toEqual(resolveSettingsSync({ start: project, home }));
    expect(settings).toMatchObject({
      method: { value: 'js', source: 'defaults' }, style: { value: 'default', source: 'defaults' },
      assetPacks: [{ name: 'home', path: './icons' }], libraries: [{ name: 'ui', path: 'ui.mjs' }],
    });
    await write(projectProfile(), JSON.stringify({ ...profile, style: 'handwritten' }));
    expect((await resolveSettings({ start: project, home })).style.value).toBe('handwritten');
    await write(projectProfile(), '{"method":"js","style":"draw"}');
    expect(await readProfile(projectProfile())).toEqual({ method: 'js', style: 'default' });
  });

  it.each([
    { style: 'plantuml' },
    { style: 'my theme.iuml' },
    { method: 'js', style: '../missing/theme.iuml' },
  ])('ignores an obsolete style independently of the method in %j', async (profile) => {
    await write(userProfile(), '{"style":"handwritten"}');
    const assetPacks = [{ name: 'home', path: './icons' }];
    const libraries = [{ name: 'ui', path: './ui.mjs' }];
    await write(projectProfile(), JSON.stringify({ ...profile, assetPacks, libraries }));
    const settings = await resolveSettings({ start: project, home });
    expect(settings).toEqual(resolveSettingsSync({ start: project, home }));
    expect(settings).toMatchObject({
      method: { value: 'js', source: 'method' in profile ? 'project' : 'defaults' },
      style: { value: 'handwritten', source: 'user' }, assetPacks, libraries,
    });
  });

  it('honors an explicit build style and refuses unsupported styles', async () => {
    expect(await resolveBuildStyle('handwritten')).toBe('handwritten');
    expect(await resolveBuildStyle('default')).toBe('default');
    await expect(resolveBuildStyle('unknown')).rejects.toMatchObject({
      diagnostics: [expect.objectContaining({ code: 'CLI_ARGUMENT', path: '/style' })],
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
      ['{"method": "js",', 'SETTINGS_JSON', '/'],
      ['[]', 'SETTINGS_INVALID', '/'],
      ['{"method": "js", "theme": "dark"}', 'SETTINGS_INVALID', '/theme'],
      ['{"__proto__": {"method": "js"}}', 'SETTINGS_INVALID', '/__proto__'],
      // RFC 6901: `~` is written `~0` and `/` is written `~1`.
      ['{"a/b~c": 1}', 'SETTINGS_INVALID', '/a~1b~0c'],
      ['{"style": "../styles/style.json"}', 'SETTINGS_INVALID', '/style'],
      ['{"method": "python"}', 'SETTINGS_INVALID', '/method'],
      ['{"style": "dark"}', 'SETTINGS_INVALID', '/style'],
      ['{"method":"text","style":"unknown"}', 'SETTINGS_INVALID', '/style'],
      ['{"style":"/tmp/bad.iuml"}', 'SETTINGS_INVALID', '/style'],
      ['{"style":".iuml"}', 'SETTINGS_INVALID', '/style'],
      ['{"style":"folder.iuml/"}', 'SETTINGS_INVALID', '/style'],
      ['{"style":"../test.iuml///"}', 'SETTINGS_INVALID', '/style'],
      ['{"style":"one\\u2028two.iuml"}', 'SETTINGS_INVALID', '/style'],
      ['{"style":"one\\u2029two.iuml"}', 'SETTINGS_INVALID', '/style'],
      ['{"style":"../styles/50% zoom.iuml"}', 'SETTINGS_INVALID', '/style'],
      ['{"style":"../styles/part!1.iuml"}', 'SETTINGS_INVALID', '/style'],
      ['{"style":"../styles/two\\nlines.iuml"}', 'SETTINGS_INVALID', '/style'],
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

describe('locus-draw settings', () => {
  const cli = fileURLToPath(new URL('../../src/bin/locus-draw.ts', import.meta.url));
  const loader = createRequire(import.meta.url).resolve('tsx');
  const run = (cwd: string, ...args: string[]) => spawnSync(process.execPath, ['--import', loader, cli, ...args], {
    cwd, encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home },
  });

  it('keeps library discovery available when a profile only has a retired style', async () => {
    await write(projectProfile(), '{"style":"plantuml"}');
    const list = run(project, 'library', 'list', '--json');
    expect(list.status, list.stderr).toBe(0);
    expect(JSON.parse(list.stdout)).toEqual({ libraries: [] });
    const settings = run(project, 'settings');
    expect(settings.status, settings.stderr).toBe(0);
    expect(JSON.parse(settings.stdout).style).toEqual({ value: 'default', source: 'defaults' });
  });

  it('prints the effective settings as JSON and writes nothing', async () => {
    await write(userProfile(), '{"style": "handwritten"}');
    const before = await readdir(project, { recursive: true });
    const result = run(join(project, 'docs/diagrams'), 'settings');
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      method: { value: 'js', source: 'defaults' },
      style: { value: 'handwritten', source: 'user', path: userProfile() },
      profiles: { project: { path: projectProfile(), found: false } },
    });
    expect(await readdir(project, { recursive: true })).toEqual(before);
    const legacyPath = await write(join(project, '.locus-draw.json'), '{"method":"js"}');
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
    expect(help.stdout).toContain('The defaults are method js and style default.');
    expect(help.stdout).toContain('<project root>/.locus/locus.draw.json');
    const top = run(project, '--help');
    expect(top.status, top.stderr).toBe(0);
    const commands = [...top.stdout.matchAll(/^  locus-draw (\S+)/gm)].map(match => match[1]);
    expect([...new Set(commands)].sort()).toEqual([
      'assets', 'doctor', 'example', 'library', 'semantic-redraw-spec', 'settings', 'setup', 'tree-spec',
    ]);
    expect(run(project, 'help').status).toBe(0);
  }, 60000);
});
