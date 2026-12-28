import { access, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { setupMain } from "../../src/cli/setup.js";
import { browserCache, browserCandidates, launchBrowser, managedBrowser, toolCache } from "../../src/standalone/node/browsers.js";

let root: string;
let output: string;
const close = vi.fn(async () => {});
const launch = vi.fn(async () => ({ close }));
vi.mock("playwright-core", () => ({ chromium: { launch } }));

it("tries the system browser after a managed binary fails to launch", async () => {
  launch.mockRejectedValueOnce(new Error("corrupted shell"));
  const second = { source: "system", path: "working" } as const;
  const result = await launchBrowser([{ path: "broken", source: "managed" }, second], 5000);
  expect(result.location).toEqual(second);
  expect(launch).toHaveBeenLastCalledWith(expect.objectContaining({ executablePath: "working" }));
  await result.session.close();
});

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "draw-runtime-"));
  for (const name of ["HOME", "USERPROFILE", "XDG_CACHE_HOME", "LOCALAPPDATA"]) vi.stubEnv(name, root);
  vi.stubEnv("CHROMIUM_PATH", undefined);
  vi.stubEnv("PATH", root);
  output = "";
  vi.spyOn(process.stdout, "write").mockImplementation(data => { output = data.toString(); return true; });
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});

it("prefers an explicit path, reuses the managed shell, and removes only Draw's cache", async () => {
  expect(toolCache().startsWith(root)).toBe(true);
  const shell = managedBrowser()!;
  expect(shell.startsWith(browserCache())).toBe(true);
  await mkdir(dirname(shell), { recursive: true });
  await writeFile(shell, "fixture", { mode: 0o755 });
  const keep = join(toolCache(), "unrelated");
  await writeFile(keep, "keep");
  expect(await browserCandidates(process.execPath)).toEqual([{ source: "explicit", path: process.execPath }]);
  expect((await browserCandidates())[0]).toEqual({ source: "managed", path: shell });
  await setupMain(["setup", "chromium"]);
  expect(JSON.parse(output)).toMatchObject({ status: "available", browser: { source: "managed" } });
  await setupMain(["setup", "remove", "chromium"]);
  expect(JSON.parse(output).status).toBe("removed");
  await expect(access(shell)).rejects.toMatchObject({ code: "ENOENT" });
  await setupMain(["setup", "remove", "chromium"]);
  expect(JSON.parse(output).status).toBe("absent");
  expect(await readFile(keep, "utf8")).toBe("keep");
});

it("refuses invalid requests and never substitutes for a bad explicit path", async () => {
  vi.stubEnv("CHROMIUM_PATH", join(root, "missing"));
  await expect(setupMain(["doctor"])).rejects.toThrow(/specified Chromium/);
  await expect(setupMain(["setup", "chromium"])).rejects.toThrow(/specified Chromium/);
  for (const argv of [["setup", "resvg"], ["setup", "remove", "other"], ["setup", "chromium", "--unknown"], ["doctor", "--bad"]])
    await expect(setupMain(argv)).rejects.toMatchObject({ diagnostics: [{ code: "CLI_ARGUMENT", path: "/setup", message: expect.any(String) }] });
  await expect(access(toolCache())).rejects.toMatchObject({ code: "ENOENT" });
});

it.skipIf(process.platform === "win32")("does not follow a symlink when removing a browser", async () => {
  await mkdir(toolCache(), { recursive: true });
  const foreign = join(root, "outside");
  await mkdir(foreign);
  await symlink(foreign, browserCache());
  await expect(setupMain(["setup", "remove", "chromium"])).rejects.toThrow(/real directory/);
  await access(foreign);
});

it("reports the working renderer without downloading tools", async () => {
  vi.stubEnv("CHROMIUM_PATH", process.execPath);
  await setupMain(["doctor", "--json"]);
  expect(JSON.parse(output)).toEqual({
    chromium: { source: "explicit", path: process.execPath }, resvg: true, jsRenderer: "chromium",
  });
  await expect(access(toolCache())).rejects.toMatchObject({ code: "ENOENT" });
});

it("reports the bundled renderer when no browser can start", async () => {
  launch.mockRejectedValue(new Error("unavailable browser"));
  try {
    await setupMain(["doctor"]);
    expect(JSON.parse(output)).toEqual({ chromium: null, resvg: true, jsRenderer: "resvg" });
    await expect(access(toolCache())).rejects.toMatchObject({ code: "ENOENT" });
  } finally {
    launch.mockImplementation(async () => ({ close }));
  }
});
