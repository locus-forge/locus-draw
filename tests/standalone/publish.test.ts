import { mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { publish } from "../../src/standalone/node/publish.js";

vi.mock("node:fs/promises", async importOriginal => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  return { ...actual, rename: vi.fn(actual.rename) };
});

let root: string;
const files = [["scene.excalidraw", "scene"], ["scene.png", Buffer.from("preview")]] as const;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "draw-publish-"));
});
afterEach(async () => {
  vi.resetAllMocks();
  await rm(root, { recursive: true, force: true });
});

it("cleans up partial writes so a retry can publish the full export", async () => {
  const target = join(root, "result");
  // A second exclusive write to the same file fails after the first one succeeds.
  await expect(publish(target, [files[0], files[0]])).rejects.toMatchObject({ code: "EEXIST" });
  expect(await readdir(root)).toEqual([]);
  await publish(target, files);
  expect((await readdir(target)).sort()).toEqual(["scene.excalidraw", "scene.png"]);
});

it("leaves a competing export intact and removes its own staging directory", async () => {
  const target = join(root, "result");
  await mkdir(target);
  await expect(publish(target, files)).rejects.toMatchObject({ diagnostics: [{ code: "OUTPUT_EXISTS" }] });
  expect(await readdir(target)).toEqual([]);
  expect(await readdir(root)).toEqual(["result"]);
});

it("keeps files written by another process while the export is being published", async () => {
  const target = join(root, "result");
  const actual = await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises");
  vi.mocked(rename).mockImplementationOnce(async (from, to) => {
    await mkdir(target, { recursive: true });
    await writeFile(join(target, "theirs.txt"), "foreign");
    return actual.rename(from, to);
  });
  await expect(publish(target, files)).rejects.toMatchObject({
    diagnostics: [{ code: "OUTPUT_EXISTS", message: expect.stringContaining("files were kept") }],
  });
  expect(await readdir(root)).toEqual(["result"]);
  expect(await readdir(target)).toEqual(["theirs.txt"]);
  expect(await readFile(join(target, "theirs.txt"), "utf8")).toBe("foreign");
});

it("releases the Windows directory claim before rename and handles races in that window", async () => {
  const platform = Object.getOwnPropertyDescriptor(process, "platform")!;
  const actual = await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises");
  const windowsRename = async (from: Parameters<typeof rename>[0], to: Parameters<typeof rename>[1]) => {
    if (await actual.stat(to).then(() => true, () => false))
      throw Object.assign(new Error("Cannot replace an existing directory."), { code: "EPERM" });
    return actual.rename(from, to);
  };
  Object.defineProperty(process, "platform", { value: "win32" });
  try {
    vi.mocked(rename).mockImplementationOnce(windowsRename);
    await publish(join(root, "first"), files);
    expect(await readFile(join(root, "first", "scene.excalidraw"), "utf8")).toBe("scene");

    const target = join(root, "second");
    vi.mocked(rename).mockImplementationOnce(async (from, to) => {
      await mkdir(target);
      await writeFile(join(target, "theirs.txt"), "foreign");
      return windowsRename(from, to);
    });
    await expect(publish(target, files)).rejects.toMatchObject({ diagnostics: [{ code: "OUTPUT_EXISTS" }] });
    expect((await readdir(root)).sort()).toEqual(["first", "second"]);
    expect(await readFile(join(target, "theirs.txt"), "utf8")).toBe("foreign");
  } finally {
    Object.defineProperty(process, "platform", platform);
  }
});
