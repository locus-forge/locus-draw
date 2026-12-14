import { access, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { setupMain } from "../../src/cli/setup.js";
import { browserCache, browserCandidates, launchBrowser, managedBrowser } from "../../src/standalone/node/browsers.js";
import { toolCache } from "../../src/standalone/node/tools.js";
import { findPlantuml } from "../../src/plantuml-transfer/runner.js";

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
  for (const name of ["CHROMIUM_PATH", "LOCUS_DRAW_PLANTUML", "JAVA_HOME", "GRAPHVIZ_DOT"]) vi.stubEnv(name, undefined);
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
  for (const argv of [["setup", "resvg"], ["setup", "remove", "java"], ["setup", "java", "--unknown"], ["doctor", "--bad"]])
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

it.skipIf(process.platform === "win32")("reports available tools without downloading them and honors explicit PlantUML", async () => {
  const java = join(root, "java"), dot = join(root, "dot"), plantuml = join(root, "plantuml");
  await writeFile(java, '#!/bin/sh\necho \'openjdk version "21"\' >&2\n', { mode: 0o755 });
  await writeFile(dot, "#!/bin/sh\nexit 0\n", { mode: 0o755 });
  await writeFile(plantuml, "#!/bin/sh\necho PlantUML version 1.2026.6\n", { mode: 0o755 });
  vi.stubEnv("CHROMIUM_PATH", process.execPath);
  await setupMain(["doctor", "--json"]);
  expect(JSON.parse(output)).toMatchObject({ graphviz: dot, java, plantuml: { path: plantuml }, plantumlTransfer: true });
  for (const tool of ["java", "graphviz", "plantuml"]) {
    await setupMain(["setup", tool]);
    expect(JSON.parse(output).status).toBe("available");
  }
  await expect(access(toolCache())).rejects.toMatchObject({ code: "ENOENT" });
  const jar = join(root, "test.jar");
  await writeFile(jar, "not executable");
  await writeFile(java, '#!/bin/sh\nif [ "$1" = "-version" ]; then echo \'openjdk version "21"\'; elif [ "$2" = "-jar" ] && [ "$4" = "--version" ]; then echo PlantUML version 1.2026.6; else exit 1; fi\n');
  expect(await findPlantuml({ plantumlPath: jar })).toEqual({ path: jar, version: "1.2026.6" });
});
