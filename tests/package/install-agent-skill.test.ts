import { cp, lstat, mkdir, mkdtemp, readdir, readFile, rename, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isDirectGlobalNpmInstall, syncBundledAgentSkill } from "../../src/package/install-agent-skill.js";

vi.mock("node:fs/promises", async importOriginal => {
  const fs = await importOriginal<typeof import("node:fs/promises")>();
  return { ...fs, rename: vi.fn(fs.rename) };
});

let home: string;
let source: string;
let skills: string;
let target: string;
const marker = ".locus-draw-managed.json";
const install = (version = "0.9.2") => syncBundledAgentSkill(source, home, version);
const read = (name: string) => readFile(join(target, name), "utf8");

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "draw install "));
  source = join(home, "bundle");
  skills = join(home, ".agents", "skills");
  target = join(skills, "locus-draw");
  await mkdir(join(source, "references"), { recursive: true });
  await writeFile(join(source, "references", "runtime.md"), "First edition");
  await writeFile(join(source, "SKILL.md"), "Draw");
});

afterEach(async () => {
  vi.clearAllMocks();
  await rm(home, { recursive: true, force: true });
});

describe("direct global npm installation", () => {
  it("distinguishes the top-level package from a nested dependency and a local or temporary install", async () => {
    const modules = join(home, process.platform === "win32" ? "" : "lib", "node_modules");
    const direct = join(modules, "@locus-forge", "locus-draw");
    const nested = join(modules, "host", "node_modules", "@locus-forge", "locus-draw");
    await mkdir(nested, { recursive: true });
    const env = {
      npm_lifecycle_event: "postinstall", npm_command: "install",
      npm_config_global: "true", npm_config_global_prefix: home,
    };
    expect(await isDirectGlobalNpmInstall(nested, env)).toBe(false);
    await mkdir(direct, { recursive: true });
    expect(await isDirectGlobalNpmInstall(nested, env)).toBe(false);
    expect(await isDirectGlobalNpmInstall(direct, env)).toBe(true);
    expect(await isDirectGlobalNpmInstall(direct, { ...env, npm_command: "update" })).toBe(true);
    const local = { ...env, npm_config_global: undefined };
    expect(await isDirectGlobalNpmInstall(direct, local)).toBe(false);
    expect(await isDirectGlobalNpmInstall(direct, { ...local, npm_config_location: "global" })).toBe(true);
    expect(await isDirectGlobalNpmInstall(direct, { ...env, npm_command: "exec" })).toBe(false);
    expect(await isDirectGlobalNpmInstall(source, env)).toBe(false);
  });
});

describe("Draw skill installation", () => {
  it("installs the entire tree and updates a managed copy without leaving obsolete files", async () => {
    expect(await install()).toBe("installed");
    expect(await read("references/runtime.md")).toBe("First edition");
    expect(await install()).toBe("updated");
    await rm(join(source, "references", "runtime.md"));
    await writeFile(join(source, "SKILL.md"), "Draw v2");
    await writeFile(join(source, "icon.png"), Buffer.from([0, 128, 255]));
    expect(await install("0.9.3")).toBe("updated");
    expect(JSON.parse(await read(marker)).packageVersion).toBe("0.9.3");
    expect(await read("SKILL.md")).toBe("Draw v2");
    expect(await readFile(join(target, "icon.png"))).toEqual(Buffer.from([0, 128, 255]));
    expect(await readdir(join(target, "references"))).toEqual([]);
    expect(await readdir(skills)).toEqual(["locus-draw"]);
  });

  it("adopts an identical manual copy and updates it on the next release", async () => {
    await cp(source, target, { recursive: true });
    expect(await install()).toBe("adopted");
    await writeFile(join(source, "SKILL.md"), "Updated");
    expect(await install("0.9.3")).toBe("updated");
    expect(await read("SKILL.md")).toBe("Updated");
  });

  it.each(["manual", "managed"])("keeps edits and new files in a %s skill", async kind => {
    if (kind === "managed") await install();
    else await cp(source, target, { recursive: true });
    await writeFile(join(target, "notes.txt"), "Keep me");
    expect(await install("0.9.3")).toBe("preserved");
    expect(await read("notes.txt")).toBe("Keep me");
    await rm(join(target, "notes.txt"));
    await writeFile(join(target, "SKILL.md"), "Mine instead of Draw");
    expect(await install("0.9.3")).toBe("preserved");
    expect(await read("SKILL.md")).toBe("Mine instead of Draw");
    expect(await readdir(skills)).toEqual(["locus-draw"]);
  });

  it("preserves an unmarked manual edit even when the file size is unchanged", async () => {
    await cp(source, target, { recursive: true });
    await writeFile(join(target, "SKILL.md"), "Mine");
    expect(await install()).toBe("preserved");
    expect(await read("SKILL.md")).toBe("Mine");
    await expect(read(marker)).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("leaves a foreign or damaged ownership record untouched", async () => {
    await install();
    const record = JSON.parse(await read(marker));
    await writeFile(join(target, marker), JSON.stringify({ ...record, managedBy: "other" }));
    expect(await install()).toBe("preserved");
    await writeFile(join(target, marker), "{");
    await expect(install()).rejects.toThrow();
    expect(await read(marker)).toBe("{");
    expect(await read("SKILL.md")).toBe("Draw");
  });

  it.each([".agents", ".agents/skills", ".agents/skills/locus-draw"])("refuses a symlink at %s", async name => {
    const link = join(home, name);
    await mkdir(join(link, ".."), { recursive: true });
    await symlink(source, link, "junction");
    await expect(install()).rejects.toThrow();
    expect((await lstat(link)).isSymbolicLink()).toBe(true);
    expect((await readdir(source)).sort()).toEqual(["SKILL.md", "references"]);
  });

  it("preserves a link added to a managed skill", async () => {
    await install();
    await symlink(source, join(target, "link"), "junction");
    await expect(install()).rejects.toThrow(/linked or special/);
    expect((await lstat(join(target, "link"))).isSymbolicLink()).toBe(true);
    expect(await readdir(skills)).toEqual(["locus-draw"]);
  });

  it("preserves a file saved just as the live skill is moved aside", async () => {
    await install();
    await writeFile(join(source, "SKILL.md"), "Updated");
    const move = vi.mocked(rename);
    const realMove = move.getMockImplementation()!;
    move.mockImplementationOnce(async (from, to) => {
      expect(from).toBe(target);
      await writeFile(join(target, "personal-notes.txt"), "Saved during upgrade");
      await realMove(from, to);
    });
    expect(await install("0.9.3")).toBe("preserved");
    expect(await read("personal-notes.txt")).toBe("Saved during upgrade");
    expect(await read("SKILL.md")).toBe("Draw");
    expect(await readdir(skills)).toEqual(["locus-draw"]);
  });

  it("retains late writes through an open directory instead of deleting the backup recursively", async () => {
    await install();
    const move = vi.mocked(rename);
    const realMove = move.getMockImplementation()!;
    let backup = "";
    move.mockImplementationOnce(realMove).mockImplementationOnce(async (from, to) => {
      backup = join(dirname(String(from)), "previous");
      await writeFile(join(backup, "notes.txt"), "Late notes");
      await writeFile(join(backup, "SKILL.md"), "Local edits made after validation");
      await realMove(from, to);
    });
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      expect(await install("0.9.3")).toBe("updated");
      expect(await readFile(join(backup, "notes.txt"), "utf8")).toBe("Late notes");
      expect(await readFile(join(backup, "SKILL.md"), "utf8")).toBe("Local edits made after validation");
      expect(await read("SKILL.md")).toBe("Draw");
      expect(warning).toHaveBeenCalledWith(expect.stringContaining(backup));
    } finally {
      warning.mockRestore();
    }
  });

  it("does not unlink a replacement saved under the same name during cleanup", async () => {
    await install();
    const move = vi.mocked(rename);
    const realMove = move.getMockImplementation()!;
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    let recovery = "";
    move.mockImplementation(async (from, to) => {
      if (String(from).endsWith(join("previous", "SKILL.md"))) {
        await writeFile(from + ".tmp", "My draft");
        await realMove(from + ".tmp", from);
        recovery = String(to);
      }
      await realMove(from, to);
    });
    try {
      expect(await install("0.9.3")).toBe("updated");
      expect(recovery).not.toBe("");
      expect(await readFile(recovery, "utf8")).toBe("My draft");
      expect(warning).toHaveBeenCalledWith(expect.stringContaining(recovery));
      expect(await read("SKILL.md")).toBe("Draw");
    } finally {
      move.mockImplementation(realMove);
      warning.mockRestore();
    }
  });

  it("retries a busy directory and restores the previous copy on a failed swap", async () => {
    vi.mocked(rename).mockRejectedValueOnce(Object.assign(new Error("busy"), { code: "EBUSY" }));
    expect(await install()).toBe("installed");
    await writeFile(join(source, "SKILL.md"), "Updated");
    const move = vi.mocked(rename);
    move.mockImplementationOnce(move.getMockImplementation()!).mockRejectedValueOnce(new Error("swap failed"));
    await expect(install("0.9.3")).rejects.toThrow("swap failed");
    expect(await read("SKILL.md")).toBe("Draw");
    expect(await readdir(skills)).toEqual(["locus-draw"]);
  });
});
