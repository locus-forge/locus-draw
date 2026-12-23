import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";

function resolveNpmInvocation(): {
  command: string;
  prefixArgs: string[];
  canShadowNpmOnPath: boolean;
} {
  const fromEnv = process.env.npm_execpath;
  if (fromEnv && existsSync(fromEnv)) {
    return { command: process.execPath, prefixArgs: [fromEnv], canShadowNpmOnPath: true };
  }
  const nodeDir = dirname(process.execPath);
  const candidates = [
    join(nodeDir, "node_modules", "npm", "bin", "npm-cli.js"),
    join(nodeDir, "..", "lib", "node_modules", "npm", "bin", "npm-cli.js"),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return { command: process.execPath, prefixArgs: [candidate], canShadowNpmOnPath: true };
    }
  }
  return { command: "npm", prefixArgs: [], canShadowNpmOnPath: false };
}

function envWithPrependedPath(dir: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  const pathKeys = Object.keys(env).filter((key) => /^path$/i.test(key));
  if (pathKeys.length === 0) {
    env.PATH = dir;
    return env;
  }
  for (const key of pathKeys) {
    env[key] = env[key] ? `${dir}${delimiter}${env[key]}` : dir;
  }
  return env;
}

/**
 * Lists files included by `npm pack --dry-run --json` without letting npm 10's
 * directory fetcher run `prepare` (`npm run build` -> `rmSync('dist')`) in
 * parallel with other Vitest workers reading `dist/`.
 */
export function listNpmPackPaths(repoRoot: string): string[] {
  const scratch = mkdtempSync(join(tmpdir(), "locus-draw-pack-dry-run-"));
  try {
    const npm = resolveNpmInvocation();
    let env: NodeJS.ProcessEnv = process.env;
    if (npm.canShadowNpmOnPath) {
      // Shadow only the inner `npm run build` invoked by npm 10's `prepare`
      // inside the OS default shell (`sh` / `cmd.exe`), avoiding `--script-shell`
      // batch-file EINVAL issues on Windows while invoking the real npm CLI directly.
      writeFileSync(join(scratch, "npm"), "#!/bin/sh\nexit 0\n", {
        encoding: "utf8",
        mode: 0o755,
      });
      writeFileSync(join(scratch, "npm.cmd"), "@exit /b 0\r\n", "utf8");
      env = envWithPrependedPath(scratch);
    }
    const result = spawnSync(
      npm.command,
      [
        ...npm.prefixArgs,
        "pack",
        "--dry-run",
        "--json",
        "--ignore-scripts",
        "--pack-destination",
        scratch,
      ],
      // The file list is over a megabyte; the default 1 MB buffer kills npm with ENOBUFS.
      { cwd: repoRoot, env, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 },
    );
    if (result.error) throw result.error;
    if (result.status !== 0) {
      throw new Error(`npm pack --dry-run failed (status ${result.status}): ${result.stderr}`);
    }
    const packets = JSON.parse(result.stdout) as Array<{
      files: Array<{ path: string }>;
    }>;
    return packets.flatMap((packet) => packet.files.map(({ path }) => path));
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
