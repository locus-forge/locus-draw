import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { prePush, withoutRepositoryEnv } from '../../scripts/pre-push.mjs';

const checkout = fileURLToPath(new URL('../../', import.meta.url));
const gitEnv = (base: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv => ({
  ...withoutRepositoryEnv(base),
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_CONFIG_GLOBAL: '/dev/null',
});
const gitIn = (cwd: string, env: NodeJS.ProcessEnv) => (...args: string[]) =>
  execFileSync('git', args, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

const cleanupDirs: string[] = [];
afterEach(() => {
  while (cleanupDirs.length) {
    const dir = cleanupDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

function createRepo(base: NodeJS.ProcessEnv = process.env) {
  const env = gitEnv(base);
  const root = mkdtempSync(join(tmpdir(), 'locus-draw-pre-push-'));
  cleanupDirs.push(root);
  const cwd = join(root, 'checkout');
  mkdirSync(cwd);
  const git = gitIn(cwd, env);
  git('init', '-q', '--initial-branch=dev');
  git('config', 'user.name', 'Hook test');
  git('config', 'user.email', 'hook-test@example.invalid');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'tag.gpgsign', 'false');
  writeFileSync(join(cwd, '.gitignore'), 'ignored/\n');
  writeFileSync(join(cwd, 'tracked.txt'), 'original\n');
  git('add', '.');
  git('commit', '-qm', 'Initial fixture');
  const previous = git('rev-parse', 'HEAD');
  const remote = join(root, 'remote.git');
  git('init', '--bare', '-q', remote);
  git('remote', 'add', 'origin', remote);
  git('push', '-q', 'origin', 'HEAD:refs/heads/dev');
  writeFileSync(join(cwd, 'tracked.txt'), 'current\n');
  git('commit', '-qam', 'Current fixture');
  const head = git('rev-parse', 'HEAD');
  const update = (revision = head, ref = 'refs/heads/dev') => `${ref} ${revision} ${ref} ${previous}\n`;
  let calls = 0;
  const run = (updates = update(), exitCode = 0) => prePush({
    cwd,
    env,
    updates,
    runValidation: () => {
      calls++;
      return exitCode;
    },
  });
  return { root, cwd, env, git, previous, head, remote, update, run, calls: () => calls };
}

describe('pre-push hook', () => {
  it('validates clean HEAD once, allowing ignored files', () => {
    const repo = createRepo();
    mkdirSync(join(repo.cwd, 'ignored'));
    writeFileSync(join(repo.cwd, 'ignored', 'generated.txt'), 'ignored output\n');
    expect(repo.run()).toBe(0);
    expect(repo.calls()).toBe(1);
  });

  it.each(['unstaged', 'staged', 'deleted', 'staged-and-restored'] as const)(
    'refuses tracked %s changes before validation',
    (kind) => {
      const repo = createRepo();
      const path = join(repo.cwd, 'tracked.txt');
      if (kind === 'deleted') unlinkSync(path);
      else writeFileSync(path, 'changed\n');
      if (kind.startsWith('staged')) repo.git('add', 'tracked.txt');
      if (kind === 'staged-and-restored') writeFileSync(path, 'current\n');
      expect(() => repo.run()).toThrow(/Tracked files differ from HEAD/);
      expect(repo.calls()).toBe(0);
    },
  );

  it('refuses untracked non-ignored files before validation', () => {
    const repo = createRepo();
    writeFileSync(join(repo.cwd, 'untracked.test.ts'), "throw new Error('untracked');\n");
    expect(() => repo.run()).toThrow(/Untracked non-ignored files exist/);
    expect(repo.calls()).toBe(0);
  });

  it.each(['previous', 'mixed', 'annotated-tag-on-previous'] as const)(
    'refuses %s revisions that do not point to HEAD',
    (kind) => {
      const repo = createRepo();
      let updates = repo.update(repo.previous);
      if (kind === 'mixed') updates = repo.update() + repo.update(repo.previous, 'refs/heads/old');
      if (kind === 'annotated-tag-on-previous') {
        repo.git('tag', '-a', 'fixture', '-m', 'Annotated fixture', repo.previous);
        updates = repo.update(repo.git('rev-parse', 'refs/tags/fixture'), 'refs/tags/fixture');
      }
      expect(() => repo.run(updates)).toThrow(/Pushed revision .* does not point to HEAD/);
      expect(repo.calls()).toBe(0);
    },
  );

  it('validates an annotated tag on HEAD through its commit', () => {
    const repo = createRepo();
    repo.git('tag', '-a', 'fixture', '-m', 'Annotated fixture');
    expect(repo.run(repo.update(repo.git('rev-parse', 'refs/tags/fixture'), 'refs/tags/fixture'))).toBe(0);
    expect(repo.calls()).toBe(1);
  });

  it('skips validation when nothing is sent or only deleting refs', () => {
    const repo = createRepo();
    writeFileSync(join(repo.cwd, 'tracked.txt'), 'uncommitted\n');
    const deletion = `(delete) ${'0'.repeat(repo.head.length)} refs/heads/old ${repo.previous}\n`;
    for (const updates of ['', deletion]) expect(repo.run(updates)).toBe(0);
    expect(repo.calls()).toBe(0);
  });

  it('runs validation through the tracked hook only for pushed commits and without repository variables', () => {
    const repo = createRepo();
    mkdirSync(join(repo.cwd, '.githooks'));
    mkdirSync(join(repo.cwd, 'scripts'));
    copyFileSync(join(checkout, '.githooks/pre-push'), join(repo.cwd, '.githooks/pre-push'));
    chmodSync(join(repo.cwd, '.githooks/pre-push'), 0o755);
    copyFileSync(join(checkout, 'scripts/pre-push.mjs'), join(repo.cwd, 'scripts/pre-push.mjs'));
    repo.git('add', '.');
    repo.git('commit', '-qm', 'Hook fixture');
    repo.git('config', 'core.hooksPath', '.githooks');

    const bin = join(repo.root, 'bin');
    const marker = join(repo.root, 'npm-calls.txt');
    mkdirSync(bin);
    writeFileSync(join(bin, 'npm'), '#!/bin/sh\necho "$*|${GIT_DIR:-}" >> "$LOCUS_DRAW_HOOK_MARKER"\nexit "${LOCUS_DRAW_HOOK_EXIT:-0}"\n');
    chmodSync(join(bin, 'npm'), 0o755);

    const push = (cwd: string, args: string[], exit = '0') =>
      spawnSync('git', ['push', '-q', ...args], {
        cwd,
        encoding: 'utf8',
        env: {
          ...repo.env,
          PATH: [bin, dirname(process.execPath), process.env.PATH].join(':'),
          LOCUS_DRAW_HOOK_MARKER: marker,
          LOCUS_DRAW_HOOK_EXIT: exit,
        },
      });
    const calls = () => (existsSync(marker) ? readFileSync(marker, 'utf8').split('\n').filter(Boolean) : []);

    expect(push(repo.cwd, ['origin', 'HEAD:refs/heads/dev'], '1').status).toBe(1);
    expect(push(repo.cwd, ['origin', 'HEAD:refs/heads/dev']).status).toBe(0);
    expect(calls()).toEqual(['run validate|', 'run validate|']);

    expect(push(repo.cwd, ['origin', 'HEAD:refs/heads/dev']).status).toBe(0);
    expect(push(repo.cwd, ['origin', 'HEAD:refs/heads/side']).status).toBe(0);
    expect(push(repo.cwd, ['origin', ':refs/heads/side']).status).toBe(0);
    expect(calls().length).toBe(3);

    const linked = join(repo.root, 'linked');
    repo.git('worktree', 'add', '-q', '--detach', linked, 'HEAD');
    writeFileSync(join(repo.cwd, 'tracked.txt'), 'other work in the main checkout\n');
    expect(push(linked, ['origin', 'HEAD:refs/heads/linked']).status).toBe(0);
    expect(calls().at(-1)).toBe('run validate|');
  });
});
