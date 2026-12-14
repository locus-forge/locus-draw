import type { Stats } from "node:fs";
import { cp, lstat, mkdir, mkdtemp, readdir, readFile, realpath, rename, rm, rmdir, unlink, writeFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { isDeepStrictEqual } from "node:util";

const packageName = "@locus-forge/locus-draw";
const marker = ".locus-draw-managed.json";

export async function isDirectGlobalNpmInstall(packageDir: string, env: NodeJS.ProcessEnv): Promise<boolean> {
  if (env.npm_lifecycle_event !== "postinstall" || !["install", "update"].includes(env.npm_command ?? "")) return false;
  if (env.npm_config_global !== "true" && env.npm_config_location !== "global") return false;
  const prefix = env.npm_config_global_prefix;
  if (!prefix || !isAbsolute(prefix)) return false;

  // Dependencies of a global CLI also see npm_config_global. Only the top-level
  // Draw package in this prefix owns the user's skill.
  const modules = join(prefix, process.platform === "win32" ? "" : "lib", "node_modules");
  const expected = await realpath(join(modules, packageName)).catch(() => null);
  return expected !== null && expected === await realpath(packageDir);
}

async function inspect(path: string) {
  try {
    return await lstat(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

async function ensureDirectory(path: string) {
  try {
    await mkdir(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST" || !(await lstat(path)).isDirectory()) throw error;
  }
}

type Inventory = Record<string, number[]>;

function fileState(entry: Stats) {
  return [entry.size, entry.mtimeMs, entry.ctimeMs];
}

// Keep a local record of the installed files. A new, deleted or changed file
// makes this a user-maintained tree. Never descend into symbolic links.
async function inventory(root: string) {
  const files: Inventory = Object.create(null);
  async function visit(relative: string) {
    for (const name of await readdir(join(root, relative))) {
      const path = join(relative, name);
      if (path === marker) continue;
      const entry = await lstat(join(root, path));
      if (entry.isDirectory()) {
        files[path] = [];
        await visit(path);
      } else if (entry.isFile()) {
        files[path] = fileState(entry);
      } else {
        throw new Error(`Cannot replace a linked or special file at ${join(root, path)}`);
      }
    }
  }
  await visit("");
  return { ...files };
}

async function matchesBundle(source: string, target: string, files: Inventory) {
  const bundled = await inventory(source);
  if (Object.keys(bundled).length !== Object.keys(files).length) return false;
  for (const [name, metadata] of Object.entries(bundled)) {
    if (!Object.hasOwn(files, name) || files[name].length !== metadata.length || files[name][0] !== metadata[0]) return false;
    if (metadata.length && !(await readFile(join(source, name))).equals(await readFile(join(target, name)))) return false;
  }
  return true;
}

// A process with an open directory can still write to the old tree after
// the swap. Only unlink known, unchanged files. rmdir refuses any late additions.
async function retireBackup(root: string, record: string) {
  const expected: Inventory = JSON.parse(record).files;
  async function remove(relative: string) {
    const directory = join(root, relative);
    if (!(await lstat(directory)).isDirectory()) throw new Error("Backup was replaced");
    for (const name of await readdir(directory)) {
      const path = join(relative, name);
      if (!Object.hasOwn(expected, path)) continue;
      if (expected[path].length === 0) {
        await remove(path);
      } else {
        const file = join(root, path);
        const entry = await lstat(file);
        if (!entry.isFile() || !isDeepStrictEqual(fileState(entry), expected[path])) continue;
        // An editor can replace the old name between lstat and deletion. Isolate
        // the entry first, then verify the file we actually moved. Renames change ctime.
        const pending = join(root, "..", "retiring-" + name);
        await rename(file, pending);
        const moved = await lstat(pending);
        if (!moved.isFile() || moved.dev !== entry.dev || moved.ino !== entry.ino ||
            moved.size !== entry.size || moved.mtimeMs !== entry.mtimeMs) {
          throw new Error(`Saved the replacement for ${path} at ${pending}`);
        }
        await unlink(pending);
      }
    }
    if (!relative) {
      const path = join(root, marker);
      if ((await lstat(path)).isFile() && await readFile(path, "utf8") === record) await unlink(path);
    }
    await rmdir(directory);
  }
  await remove("");
}

async function move(from: string, to: string) {
  // Windows can briefly hold a just-written file open.
  for (let attempt = 0; ; attempt++) {
    try {
      return await rename(from, to);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (attempt === 4 || !(code === "EBUSY" || (process.platform === "win32" && (code === "EPERM" || code === "EACCES")))) throw error;
      await new Promise(resolve => setTimeout(resolve, 25 * 2 ** attempt));
    }
  }
}

export async function syncBundledAgentSkill(source: string, home: string, version: string) {
  if (!isAbsolute(home) || !version) throw new Error("Missing home directory or package version");
  if (!(await lstat(source)).isDirectory() || !(await lstat(join(source, "SKILL.md"))).isFile()) {
    throw new Error("Missing bundled Draw skill");
  }

  const agents = join(home, ".agents");
  const skills = join(agents, "skills");
  const target = join(skills, "locus-draw");
  await ensureDirectory(agents);
  await ensureDirectory(skills);
  const existing = await inspect(target);
  const markerPath = join(target, marker);
  const ownership = { schemaVersion: 1, managedBy: packageName, packageVersion: version };
  let previousRecord: string | undefined;
  if (existing) {
    if (!existing.isDirectory()) throw new Error(`Expected a directory at ${target}`);
    const record = await inspect(markerPath);
    if (!record) {
      // Adopt an exact copy from a previous manual install without replacing it.
      const files = await inventory(target);
      if (!(await matchesBundle(source, target, files))) return "preserved";
      await writeFile(markerPath, JSON.stringify({ ...ownership, files }), { flag: "wx" });
      return "adopted";
    }
    if (!record.isFile()) return "preserved";
    previousRecord = await readFile(markerPath, "utf8");
    const previous = JSON.parse(previousRecord);
    if (previous?.schemaVersion !== 1 || previous.managedBy !== packageName ||
        typeof previous.packageVersion !== "string" || !previous.packageVersion) return "preserved";
  }

  async function stillManaged(directory: string) {
    const current = await lstat(directory);
    if (!current.isDirectory() || current.ino !== existing?.ino || current.dev !== existing.dev) return false;
    const path = join(directory, marker);
    if (!(await lstat(path)).isFile()) return false;
    const saved = await readFile(path, "utf8");
    return saved === previousRecord && isDeepStrictEqual(JSON.parse(saved).files, await inventory(directory));
  }

  const work = await mkdtemp(join(skills, ".locus-draw-"));
  const staging = join(work, "new");
  const backup = join(work, "previous");
  let restore = false;
  try {
    await cp(source, staging, { recursive: true, verbatimSymlinks: true });
    const files = await inventory(staging);
    await writeFile(join(staging, marker), JSON.stringify({ ...ownership, files }), { flag: "wx" });

    if (existing) {
      if (!(await stillManaged(target))) return "preserved";
      await move(target, backup);
      restore = true;
      // A user may have saved a file between listing the live tree and moving it.
      // Check the detached copy before committing to discard it.
      if (!(await stillManaged(backup))) return "preserved";
    } else if (await inspect(target)) return "preserved";

    await move(staging, target);
    restore = false;
    return existing ? "updated" : "installed";
  } finally {
    if (restore) {
      try {
        await move(backup, target);
      } catch (error) {
        // Leave the work directory intact so that the old tree is recoverable.
        throw new Error(`Could not restore the previous skill. Recover it from ${backup}`, { cause: error });
      }
    }
    await rm(staging, { recursive: true, force: true, maxRetries: 3 });
    try {
      if (previousRecord && await inspect(backup)) await retireBackup(backup, previousRecord);
      await rmdir(work);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      console.warn(`locus-draw: kept remaining files at ${backup}. ${reason}`);
    }
  }
}
