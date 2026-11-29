import { mkdir, mkdtemp, rename, rm, rmdir, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { DrawSourceError } from "../../source/index.js";
function hasErrorCode(error: unknown, ...codes: string[]): boolean {
  return error instanceof Error && "code" in error && typeof error.code === "string"
    && codes.includes(error.code);
}
const fail = (code: string, path: string, message: string) => new DrawSourceError([{ code, path, message }]);

/**
 * Write the whole result into a new directory beside `destination`, on the
 * same volume, then publish it: claim `destination` with an exclusive `mkdir`
 * (it fails if anything exists there) and rename the staged directory onto
 * that empty, claimed one. A failed write leaves nothing at `destination` and
 * removes the partial directory. Nothing that another process put at
 * `destination` is replaced or removed: an existing path, or files written
 * into the claimed directory before the rename, give `OUTPUT_EXISTS`.
 *
 * Windows renames a directory only to a free name, so there the empty claim
 * is removed just before the rename. A directory or file another process
 * creates in that short window makes the rename fail with `OUTPUT_EXISTS`,
 * and what it created stays. On every platform a process that deletes or
 * replaces the claimed directory itself is not guarded against.
 */
export async function publish(destination: string, files: readonly (readonly [string, string | Buffer])[]) {
  const parent = dirname(destination);
  await mkdir(parent, { recursive: true });
  const staging = await mkdtemp(join(parent, `.${basename(destination)}.partial-`));
  const taken = (message: string) => fail("OUTPUT_EXISTS", "/out-dir", message);
  const kept = "Another process wrote into the output directory while it was published; its files were kept. Use a new output directory.";
  let claimed = false;
  try {
    for (const [name, content] of files) await writeFile(join(staging, name), content, { flag: "wx" });
    await mkdir(destination).catch((error: unknown) => {
      throw hasErrorCode(error, "EEXIST") ? taken("Use a new output directory.") : error;
    });
    claimed = true;
    if (process.platform === "win32") {
      await rmdir(destination).catch((error: unknown) => {
        throw hasErrorCode(error, "ENOTEMPTY") ? taken(kept) : error;
      });
      claimed = false;
    }
    await rename(staging, destination).catch(async (error: unknown) => {
      const occupied = hasErrorCode(error, "ENOTEMPTY", "EEXIST", "ENOTDIR", "EISDIR")
        || (hasErrorCode(error, "EPERM", "EACCES") && (await stat(destination).then(() => true, () => false)));
      throw occupied ? taken(kept) : error;
    });
  } catch (error) {
    await rm(staging, { recursive: true, force: true });
    // Only the empty directory claimed here is removed; rmdir keeps any foreign file.
    if (claimed) await rmdir(destination).catch(() => {});
    throw error;
  }
}
