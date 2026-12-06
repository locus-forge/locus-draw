import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import {
  AssetRegistry,
  Scene,
  assertNativeBindings,
  layout,
  loadConfiguredAssets,
  loadConfiguredAssetsSync,
} from "../../src/index.js";
import {
  loadLibraryManifestSync,
  resolveLibraries,
  resolveLibrariesSync,
  resolveSettings,
  resolveSettingsSync,
} from "../../src/cli/settings.js";

const FOOTBALL_LIB_DIR = fileURLToPath(
  new URL("../../examples/custom-libraries/football-tactics", import.meta.url),
);
const CLI_ENTRY = fileURLToPath(new URL("../../src/bin/locus-draw.ts", import.meta.url));
const TSX_LOADER = createRequire(import.meta.url).resolve("tsx");
const SAMPLE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" stroke="currentColor"><circle cx="12" cy="12" r="8"/></svg>';

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), prefix)));
  tempDirs.push(dir);
  return dir;
}

function runCli(cwd: string, home: string, ...args: string[]) {
  return spawnSync(process.execPath, ["--import", TSX_LOADER, CLI_ENTRY, ...args], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, HOME: home, USERPROFILE: home },
  });
}

function diagnosticsOfSync(work: () => unknown): Array<Record<string, unknown>> {
  try {
    work();
  } catch (error) {
    return (error as { diagnostics?: Array<Record<string, unknown>> }).diagnostics ?? [];
  }
  return [];
}

function createSampleLibrary(rootDir: string, options: {
  name?: string;
  packName?: string;
  packSvgTitle?: string;
  throwInJs?: boolean;
} = {}) {
  const libName = options.name ?? "sample-kit";
  const packName = options.packName ?? "sample_pack";
  mkdirSync(join(rootDir, "components"), { recursive: true });
  mkdirSync(join(rootDir, "themes"), { recursive: true });
  mkdirSync(join(rootDir, "packs", packName, "svg"), { recursive: true });
  mkdirSync(join(rootDir, "examples"), { recursive: true });

  writeFileSync(join(rootDir, "SKILL.md"), "# Sample Kit\nUse sampleCard for services.\n");
  writeFileSync(
    join(rootDir, "components", "cards.mjs"),
    options.throwInJs
      ? 'throw new Error("MUST NOT BE EXECUTED DURING STATIC DISCOVERY");\n'
      : "export function sampleCard() {}\n",
  );
  writeFileSync(
    join(rootDir, "themes", "team.mjs"),
    options.throwInJs
      ? 'throw new Error("MUST NOT BE EXECUTED DURING STATIC DISCOVERY");\n'
      : "export const TEAM_THEME = Object.freeze({ surface: '#ffffff' });\n",
  );
  writeFileSync(
    join(rootDir, "packs", packName, "svg", "badge.svg"),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" stroke="currentColor"><title>${options.packSvgTitle ?? libName}</title><rect x="4" y="4" width="16" height="16"/></svg>`,
  );
  writeFileSync(join(rootDir, "examples", "demo.mjs"), "export const ok = true;\n");

  writeFileSync(
    join(rootDir, "library.json"),
    JSON.stringify({
      schemaVersion: 1,
      name: libName,
      version: "1.0.0",
      description: `Library ${libName}`,
      guidance: "./SKILL.md",
      packs: [{ name: packName, path: `./packs/${packName}` }],
      themes: [{ name: "TEAM_THEME", module: "./themes/team.mjs", summary: "Sample tokens" }],
      components: [
        {
          name: "sampleCard",
          kind: "card",
          module: "./components/cards.mjs",
          summary: "Sample measured card",
          props: ["title", { name: "status", type: "string", required: false, default: "ok" }],
          returns: "PlacedBlock",
        },
      ],
      examples: [{ name: "Demo", path: "./examples/demo.mjs", summary: "Smoke script" }],
    }),
  );
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("Locus Draw Library manifest validation", () => {
  it("loads the canonical football-tactics reference library manifest", () => {
    const manifest = loadLibraryManifestSync(FOOTBALL_LIB_DIR);
    expect(manifest.schemaVersion).toBe(1);
    expect(manifest.name).toBe("football-tactics");
    expect(manifest.guidancePath).toBe(join(FOOTBALL_LIB_DIR, "SKILL.md"));
    expect(manifest.packs).toEqual([
      {
        name: "football",
        path: "./packs/football",
        dir: join(FOOTBALL_LIB_DIR, "packs", "football"),
      },
    ]);
    expect(manifest.themes).toHaveLength(1);
    expect(manifest.components.map((c) => c.name)).toEqual([
      "drawPitch",
      "playerCard",
      "tacticNoteCard",
      "passLink",
    ]);
    expect(manifest.examples).toHaveLength(1);
  });

  it("refuses missing manifests, bad JSON, wrong schemaVersion, invalid keys/slugs, path escapes, and missing targets", () => {
    const root = makeTempDir("locus-draw-lib-invalid-");
    const missingDir = join(root, "does-not-exist");
    expect(diagnosticsOfSync(() => loadLibraryManifestSync(missingDir))).toEqual([
      expect.objectContaining({ code: "LIBRARY_NOT_FOUND" }),
    ]);

    const emptyDir = join(root, "empty");
    mkdirSync(emptyDir, { recursive: true });
    expect(diagnosticsOfSync(() => loadLibraryManifestSync(emptyDir))).toEqual([
      expect.objectContaining({ code: "LIBRARY_NOT_FOUND" }),
    ]);

    const libDir = join(root, "lib");
    createSampleLibrary(libDir);
    const manifestPath = join(libDir, "library.json");

    // Malformed JSON
    writeFileSync(manifestPath, "{ invalid json");
    expect(diagnosticsOfSync(() => loadLibraryManifestSync(libDir))).toEqual([
      expect.objectContaining({ code: "LIBRARY_JSON", path: "/", sourcePath: manifestPath }),
    ]);

    // Unsupported schemaVersion
    writeFileSync(manifestPath, JSON.stringify({ schemaVersion: 2, name: "ok" }));
    expect(diagnosticsOfSync(() => loadLibraryManifestSync(libDir))).toEqual([
      expect.objectContaining({ code: "LIBRARY_SCHEMA_VERSION", path: "/schemaVersion" }),
    ]);

    // Invalid schema cases
    const invalidDocs: Array<[unknown, string, string]> = [
      [{ schemaVersion: 1, name: "Bad Name" }, "LIBRARY_INVALID", "/name"],
      [{ schemaVersion: 1, name: "ok", extraKey: true }, "LIBRARY_INVALID", "/extraKey"],
      [{ schemaVersion: 1, name: "ok", description: "x".repeat(241) }, "LIBRARY_INVALID", "/description"],
      [{ schemaVersion: 1, name: "ok", packs: [{ name: "core", path: "./packs/sample_pack" }] }, "LIBRARY_INVALID", "/packs/0/name"],
      [
        {
          schemaVersion: 1,
          name: "ok",
          packs: [
            { name: "dup", path: "./packs/sample_pack" },
            { name: "dup", path: "./packs/sample_pack" },
          ],
        },
        "LIBRARY_INVALID",
        "/packs/1/name",
      ],
      [
        {
          schemaVersion: 1,
          name: "ok",
          components: [
            { name: "a", kind: "unknown", module: "./components/cards.mjs", summary: "x" },
          ],
        },
        "LIBRARY_INVALID",
        "/components/0/kind",
      ],
      [
        {
          schemaVersion: 1,
          name: "ok",
          components: [
            { name: "a", kind: "card", module: "./components/cards.mjs", summary: "x" },
            { name: "a", kind: "card", module: "./components/cards.mjs", summary: "y" },
          ],
        },
        "LIBRARY_INVALID",
        "/components/1/name",
      ],
      [
        { schemaVersion: 1, name: "ok", guidance: "../outside.md" },
        "LIBRARY_PATH_ESCAPE",
        "/guidance",
      ],
      [
        { schemaVersion: 1, name: "ok", packs: [{ name: "bad", path: "/etc" }] },
        "LIBRARY_PATH_ESCAPE",
        "/packs/0/path",
      ],
      [
        { schemaVersion: 1, name: "ok", guidance: "./MISSING.md" },
        "LIBRARY_TARGET_MISSING",
        "/guidance",
      ],
      [
        { schemaVersion: 1, name: "ok", packs: [{ name: "notdir", path: "./SKILL.md" }] },
        "LIBRARY_TARGET_MISSING",
        "/packs/0/path",
      ],
    ];

    for (const [doc, expectedCode, expectedPointer] of invalidDocs) {
      writeFileSync(manifestPath, JSON.stringify(doc));
      expect(diagnosticsOfSync(() => loadLibraryManifestSync(libDir)), JSON.stringify(doc)).toEqual([
        expect.objectContaining({
          code: expectedCode,
          path: expectedPointer,
          sourcePath: manifestPath,
        }),
      ]);
    }

    // Portable path escapes across POSIX and Windows-style paths
    const portableCases: Array<[string, string]> = [
      ["../outside.md", "LIBRARY_PATH_ESCAPE"],
      ["..\\outside.md", "LIBRARY_PATH_ESCAPE"],
      ["sub\\..\\..\\outside.md", "LIBRARY_PATH_ESCAPE"],
      ["C:\\Windows\\win.ini", "LIBRARY_PATH_ESCAPE"],
      ["C:relative-drive.md", "LIBRARY_PATH_ESCAPE"],
      ["\\\\server\\share\\file.md", "LIBRARY_PATH_ESCAPE"],
      ["~/secret.md", "LIBRARY_PATH_ESCAPE"],
      ["components\\cards.mjs", "LIBRARY_INVALID"],
    ];
    for (const [badPath, expectedCode] of portableCases) {
      writeFileSync(
        manifestPath,
        JSON.stringify({
          schemaVersion: 1,
          name: "ok",
          components: [{ name: "a", kind: "card", module: badPath, summary: "x" }],
        }),
      );
      expect(diagnosticsOfSync(() => loadLibraryManifestSync(libDir)), badPath).toEqual([
        expect.objectContaining({ code: expectedCode, path: "/components/0/module" }),
      ]);
    }

    // Symlink escaping outside library root (for guidance AND for library.json itself)
    const outsideFile = join(root, "secret.md");
    writeFileSync(outsideFile, "outside");
    symlinkSync(outsideFile, join(libDir, "escaped.md"));
    writeFileSync(manifestPath, JSON.stringify({ schemaVersion: 1, name: "ok", guidance: "./escaped.md" }));
    expect(diagnosticsOfSync(() => loadLibraryManifestSync(libDir))).toEqual([
      expect.objectContaining({ code: "LIBRARY_PATH_ESCAPE", path: "/guidance" }),
    ]);

    const outsideManifest = join(root, "outside-library.json");
    writeFileSync(outsideManifest, JSON.stringify({ schemaVersion: 1, name: "escaped-lib" }));
    const escapedLibDir = join(root, "escaped-lib");
    mkdirSync(escapedLibDir, { recursive: true });
    symlinkSync(outsideManifest, join(escapedLibDir, "library.json"));
    expect(diagnosticsOfSync(() => loadLibraryManifestSync(escapedLibDir))).toEqual([
      expect.objectContaining({ code: "LIBRARY_PATH_ESCAPE", path: "/" }),
    ]);
  });

  it("enforces canonical containment inside custom asset packs while allowing in-root symlinks", () => {
    const root = makeTempDir("locus-draw-pack-containment-");
    const secretSvg = join(root, "secret.svg");
    writeFileSync(secretSvg, '<svg xmlns="http://www.w3.org/2000/svg"><title>SECRET</title></svg>');

    // 1. Escaping symlinked manifest.json
    const outsideManifest = join(root, "outside-manifest.json");
    writeFileSync(outsideManifest, JSON.stringify({ assets: [] }));
    const escapedManifestPack = join(root, "escaped-manifest-pack");
    mkdirSync(escapedManifestPack, { recursive: true });
    symlinkSync(outsideManifest, join(escapedManifestPack, "manifest.json"));
    expect(() => AssetRegistry.loadPack(escapedManifestPack, { pack: "esc1" })).toThrow(/outside the pack root/);

    // 2. Escaping symlinked asset file in manifest-backed pack
    const escapedFilePack = join(root, "escaped-file-pack");
    mkdirSync(join(escapedFilePack, "svg"), { recursive: true });
    symlinkSync(secretSvg, join(escapedFilePack, "svg", "leak.svg"));
    writeFileSync(
      join(escapedFilePack, "manifest.json"),
      JSON.stringify({ assets: [{ id: "leak", filename: "svg/leak.svg" }] }),
    );
    expect(() => AssetRegistry.loadPack(escapedFilePack, { pack: "esc2" })).toThrow(/outside the pack root/);

    // 3. Escaping symlinked svg/ directory in directory-only pack
    const outsideSvgDir = join(root, "outside-svg-dir");
    mkdirSync(outsideSvgDir, { recursive: true });
    writeFileSync(join(outsideSvgDir, "leak.svg"), SAMPLE_SVG);
    const escapedSvgDirPack = join(root, "escaped-svg-dir-pack");
    mkdirSync(escapedSvgDirPack, { recursive: true });
    symlinkSync(outsideSvgDir, join(escapedSvgDirPack, "svg"));
    expect(() => AssetRegistry.loadPack(escapedSvgDirPack, { pack: "esc3" })).toThrow(/outside the pack root/);

    // 4. Escaping symlinked file in directory-only pack
    const escapedDirFilePack = join(root, "escaped-dir-file-pack");
    mkdirSync(escapedDirFilePack, { recursive: true });
    symlinkSync(secretSvg, join(escapedDirFilePack, "leak.svg"));
    expect(() => AssetRegistry.loadPack(escapedDirFilePack, { pack: "esc4" })).toThrow(/outside the pack root/);

    // 5. In-root symlink stays allowed in both directory-only and manifest-backed packs
    const validSymlinkPack = join(root, "valid-symlink-pack");
    mkdirSync(join(validSymlinkPack, "svg"), { recursive: true });
    writeFileSync(
      join(validSymlinkPack, "svg", "real.svg"),
      '<svg xmlns="http://www.w3.org/2000/svg"><title>InRoot</title></svg>',
    );
    symlinkSync(join(validSymlinkPack, "svg", "real.svg"), join(validSymlinkPack, "svg", "alias.svg"));
    const loadedValid = AssetRegistry.loadPack(validSymlinkPack, { pack: "valid_sym" });
    expect(loadedValid.resolve("alias").data.toString("utf8")).toContain("<title>InRoot</title>");
  });
});

describe("library resolution, conventional auto-discovery, unified packs, and CLI", () => {
  it("merges explicit + conventional libraries, surfaces library packs, respects explicit assetPacks precedence, and never executes library JS", async () => {
    const root = makeTempDir("locus-draw-lib-resolve-");
    const home = join(root, "home");
    const project = join(root, "project");
    mkdirSync(join(home, ".locus-draw"), { recursive: true });
    mkdirSync(join(project, ".git"), { recursive: true });
    mkdirSync(join(project, ".locus"), { recursive: true });

    // Conventional user library (~/.locus-draw/library)
    const userConvDir = join(home, ".locus-draw", "library");
    createSampleLibrary(userConvDir, {
      name: "personal-kit",
      packName: "personal_icons",
      packSvgTitle: "UserConvention",
      throwInJs: true,
    });

    // Conventional project library (.locus/draw/library)
    const projectConvDir = join(project, ".locus", "draw", "library");
    createSampleLibrary(projectConvDir, {
      name: "project-kit",
      packName: "shared_icons",
      packSvgTitle: "ProjectConvention",
      throwInJs: true,
    });

    // Explicit legacy file + explicit project library overriding football-tactics
    const legacyFile = join(project, "legacy-helpers.mjs");
    writeFileSync(legacyFile, 'throw new Error("MUST NOT EXECUTE LEGACY");\n');

    // Explicit assetPack overriding project library pack with the same name
    const explicitPackDir = join(project, "override-pack");
    mkdirSync(explicitPackDir, { recursive: true });
    writeFileSync(
      join(explicitPackDir, "badge.svg"),
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><title>ExplicitOverride</title></svg>',
    );

    writeFileSync(
      join(project, ".locus", "locus.draw.json"),
      JSON.stringify({
        method: "js",
        style: "handwritten",
        assetPacks: [{ name: "shared_icons", path: "../override-pack" }],
        libraries: [
          { name: "football-tactics", path: FOOTBALL_LIB_DIR },
          { name: "legacy-helpers", path: "../legacy-helpers.mjs", description: "Old loose helper" },
        ],
      }),
    );

    // User profile also registers football-tactics (must be overridden by project entry)
    const userOverrideLib = join(home, "user-football");
    createSampleLibrary(userOverrideLib, { name: "football-tactics", packName: "football", packSvgTitle: "UserFootball" });
    writeFileSync(
      join(home, ".locus-draw", "settings.json"),
      JSON.stringify({
        libraries: [{ name: "football-tactics", path: "~/user-football" }],
      }),
    );

    const settings = await resolveSettings({ start: project, home });
    const settingsSync = resolveSettingsSync({ start: project, home });
    expect(settingsSync).toEqual(settings);

    expect(settings.libraries?.map((l) => [l.name, l.format, l.source, l.discovery])).toEqual([
      ["football-tactics", "manifest-v1", "project", "explicit"],
      ["legacy-helpers", "legacy-file", "project", "explicit"],
      ["project-kit", "manifest-v1", "project", "convention"],
      ["personal-kit", "manifest-v1", "user", "convention"],
    ]);

    // Unified assetPacks: explicit shared_icons wins over project-kit's shared_icons;
    // football (from football-tactics) and personal_icons (from personal-kit) are surfaced automatically.
    const packMap = new Map((settings.assetPacks ?? []).map((p) => [p.name, p]));
    expect(packMap.get("shared_icons")?.dir).toBe(explicitPackDir);
    expect(packMap.get("shared_icons")?.library).toBeUndefined();
    expect(packMap.get("football")?.dir).toBe(join(FOOTBALL_LIB_DIR, "packs", "football"));
    expect(packMap.get("football")?.library).toBe("football-tactics");
    expect(packMap.get("personal_icons")?.library).toBe("personal-kit");

    // AssetRegistry.fromConfig() and fromConfigSync() load library-declared packs automatically.
    const regAsync = await loadConfiguredAssets({ start: project, home });
    const regSync = loadConfiguredAssetsSync({ start: project, home });
    expect(regAsync.resolve("football:referee_whistle").id).toBe("referee_whistle");
    expect(regSync.resolve("football:team_crest").mimeType).toBe("image/png");
    expect(regAsync.resolve("personal_icons:badge").data.toString("utf8")).toContain("<title>UserConvention</title>");
    expect(regAsync.resolve("shared_icons:badge").data.toString("utf8")).toContain("<title>ExplicitOverride</title>");

    // resolveLibraries matches sync counterpart and includes full details.
    const details = await resolveLibraries({ start: project, home });
    expect(resolveLibrariesSync({ start: project, home })).toEqual(details);
    expect(details.find((d) => d.name === "football-tactics")?.components).toHaveLength(4);

    // CLI: locus-draw library list --json (succeeds even with throwInJs modules!)
    const listRun = runCli(project, home, "library", "list", "--json");
    expect(listRun.status, listRun.stderr).toBe(0);
    const listJson = JSON.parse(listRun.stdout) as { libraries: Array<Record<string, unknown>> };
    expect(listJson.libraries.map((l) => l.name)).toEqual([
      "football-tactics",
      "legacy-helpers",
      "project-kit",
      "personal-kit",
    ]);
    expect(listJson.libraries[0]).toMatchObject({
      name: "football-tactics",
      format: "manifest-v1",
      packNames: ["football"],
      componentCount: 4,
      themeCount: 1,
    });

    // CLI: locus-draw library show football-tactics --json
    const showRun = runCli(project, home, "library", "show", "football-tactics", "--json");
    expect(showRun.status, showRun.stderr).toBe(0);
    const showJson = JSON.parse(showRun.stdout);
    expect(showJson).toMatchObject({
      name: "football-tactics",
      format: "manifest-v1",
      source: "project",
      guidancePath: join(FOOTBALL_LIB_DIR, "SKILL.md"),
      packs: [{ name: "football", dir: join(FOOTBALL_LIB_DIR, "packs", "football") }],
    });

    // CLI: locus-draw assets discovers football pack without explicit assetPacks registration!
    const assetsPacks = runCli(project, home, "assets", "packs", "--json");
    expect(assetsPacks.status, assetsPacks.stderr).toBe(0);
    expect(JSON.parse(assetsPacks.stdout)).toEqual([
      "core",
      "trading",
      "general",
      "tech",
      "shared_icons",
      "football",
      "personal_icons",
    ]);

    const assetsSearch = runCli(project, home, "assets", "search", "whistle", "--pack", "football", "--json");
    expect(assetsSearch.status, assetsSearch.stderr).toBe(0);
    expect(JSON.parse(assetsSearch.stdout)[0].result).toMatchObject({
      pack: "football",
      id: "referee_whistle",
    });

    // CLI: unknown library fails with LIBRARY_NOT_FOUND
    const unknownRun = runCli(project, home, "library", "show", "missing-lib");
    expect(unknownRun.status).toBe(1);
    expect(JSON.parse(unknownRun.stderr)).toMatchObject({
      diagnostics: [expect.objectContaining({ code: "LIBRARY_NOT_FOUND" })],
    });
  }, 60_000);

  it("deduplicates canonical roots across explicit/convention tiers and skips shadowed conventions before target validation", async () => {
    const root = makeTempDir("locus-draw-lib-dedupe-");
    const home = join(root, "home");
    const project = join(root, "project");
    mkdirSync(join(home, ".locus-draw"), { recursive: true });
    mkdirSync(join(project, ".git"), { recursive: true });
    mkdirSync(join(project, ".locus"), { recursive: true });

    // Project convention at .locus/draw/library
    const projectConvDir = join(project, ".locus", "draw", "library");
    createSampleLibrary(projectConvDir, { name: "shared-kit", packName: "proj_pack" });

    // User convention has the SAME name ("shared-kit") but a broken missing component target:
    // because it is shadowed by the project library, it must NOT break discovery.
    const userConvDir = join(home, ".locus-draw", "library");
    mkdirSync(userConvDir, { recursive: true });
    writeFileSync(
      join(userConvDir, "library.json"),
      JSON.stringify({
        schemaVersion: 1,
        name: "shared-kit",
        components: [{ name: "broken", kind: "card", module: "./missing.mjs", summary: "missing" }],
      }),
    );

    // User explicit entry points to the SAME canonical directory as project convention under another alias:
    // it must be deduplicated instead of appearing twice.
    writeFileSync(
      join(home, ".locus-draw", "settings.json"),
      JSON.stringify({
        libraries: [{ name: "user-alias-of-project-conv", path: projectConvDir }],
      }),
    );

    const resolved = await resolveLibraries({ start: project, home });
    expect(resolved.map((lib) => lib.name)).toEqual(["shared-kit"]);
    expect(resolved[0].source).toBe("project");
    expect(resolved[0].discovery).toBe("convention");
  });
});

describe("AssetRegistry merge alias collisions and double prefixing", () => {
  it("applies consistent later-wins precedence for qualified IDs vs aliases in both merge orders and preserves lookups across chained withPrefix()", () => {
    const root = makeTempDir("locus-draw-reg-prefix-");
    const redDir = join(root, "red");
    const blueDir = join(root, "blue");
    const aliasDir = join(root, "alias");
    mkdirSync(redDir, { recursive: true });
    mkdirSync(blueDir, { recursive: true });
    mkdirSync(aliasDir, { recursive: true });

    writeFileSync(join(redDir, "badge.svg"), '<svg xmlns="http://www.w3.org/2000/svg"><title>RedBadge</title></svg>');
    writeFileSync(
      join(redDir, "manifest.json"),
      JSON.stringify({ assets: [{ id: "badge", filename: "badge.svg", aliases: ["alt"] }] }),
    );
    writeFileSync(join(blueDir, "badge.svg"), '<svg xmlns="http://www.w3.org/2000/svg"><title>BlueBadge</title></svg>');
    writeFileSync(
      join(blueDir, "manifest.json"),
      JSON.stringify({ assets: [{ id: "badge", filename: "badge.svg", aliases: ["alt"] }] }),
    );
    writeFileSync(join(aliasDir, "other.svg"), '<svg xmlns="http://www.w3.org/2000/svg"><title>AliasOther</title></svg>');
    writeFileSync(
      join(aliasDir, "manifest.json"),
      JSON.stringify({ assets: [{ id: "other", filename: "other.svg", aliases: ["red:badge"] }] }),
    );

    const redPack = AssetRegistry.loadPack(redDir, { pack: "red" });
    const bluePack = AssetRegistry.loadPack(blueDir, { pack: "blue" });
    const aliasPack = AssetRegistry.loadPack(aliasDir, { pack: "alias" });

    // Order 1: aliasPack first, redPack second -> redPack's qualified `red:badge` wins.
    const order1 = AssetRegistry.merge(aliasPack, { registry: redPack, prefix: "red" });
    expect(order1.resolve("red:badge").data.toString("utf8")).toContain("<title>RedBadge</title>");

    // Order 2: redPack first, aliasPack second -> later aliasPack wins.
    const order2 = AssetRegistry.merge({ registry: redPack, prefix: "red" }, aliasPack);
    expect(order2.resolve("red:badge").data.toString("utf8")).toContain("<title>AliasOther</title>");

    // Chained withPrefix("team") on an already-merged registry preserves both qualified slots and nested aliases.
    const merged = AssetRegistry.merge(
      { registry: redPack, prefix: "red" },
      { registry: bluePack, prefix: "blue" },
    );
    const wrapped = merged.withPrefix("team");
    expect(wrapped.resolve("red:badge").data.toString("utf8")).toContain("<title>RedBadge</title>");
    expect(wrapped.resolve("team:red:badge").data.toString("utf8")).toContain("<title>RedBadge</title>");
    expect(wrapped.resolve("red:alt").data.toString("utf8")).toContain("<title>RedBadge</title>");
    expect(wrapped.resolve("team:red:alt").data.toString("utf8")).toContain("<title>RedBadge</title>");
    expect(wrapped.resolve("blue:badge").data.toString("utf8")).toContain("<title>BlueBadge</title>");
    expect(wrapped.resolve("team:blue:badge").data.toString("utf8")).toContain("<title>BlueBadge</title>");

    const isolated = merged.withPrefix("team", { includeUnprefixed: false });
    expect(isolated.resolve("team:red:badge").data.toString("utf8")).toContain("<title>RedBadge</title>");
    expect(isolated.resolve("team:blue:badge").data.toString("utf8")).toContain("<title>BlueBadge</title>");
    expect(() => isolated.resolve("red:badge")).toThrow(/Unknown asset id/);
  });
});

describe("measured tacticNoteCard and bindable drawPitch regression checks", () => {
  it("measures Excalifont widths on default Scene, uses scene.assetRegistry for icons, keeps horizontal/vertical bounds, and allows native connections to a titled pitch", async () => {
    const cardsMod = await import(
      new URL("../../examples/custom-libraries/football-tactics/components/cards.mjs", import.meta.url).href
    );
    const connectorsMod = await import(
      new URL("../../examples/custom-libraries/football-tactics/components/connectors.mjs", import.meta.url).href
    );
    const packDir = join(FOOTBALL_LIB_DIR, "packs", "football");
    const registry = AssetRegistry.loadPack(packDir, { pack: "football" });

    // Default style Scene (not explicitly "handwritten") with scene.assetRegistry set,
    // and NO duplicate `registry` option passed to drawPitch / tacticNoteCard.
    const scene = new Scene({ seed: 101, assetRegistry: registry });

    const pitch = cardsMod.drawPitch(scene, 40, 100, 420, 260, {
      title: "Bindable Titled Pitch",
      subtitle: "Decorations stay clear of field binding bounds",
      showCrest: true,
      showGoals: true,
      showCorners: true,
    });

    const noteA = cardsMod.tacticNoteCard(scene, 520, 40, {
      id: "long_note",
      title: "High Pressing Trap Rules",
      icon: "referee_whistle",
      width: 240,
      bullets: [
        "WWWWWWWW wide-glyph check: striker bends run to cut off the return passing lane immediately.",
        "The right winger locks the touchline while the right central midfielder jumps aggressively to deny any inside pass into the pivot.",
        "Far-side winger tucks narrow to protect the central zone and prepare for a vertical transition.",
      ],
    });

    const noteB = cardsMod.tacticNoteCard(scene, 520, noteA.bounds.bottom + 24, {
      id: "short_note",
      title: "Transition Target",
      icon: "stopwatch",
      width: 240,
      bullets: ["Play forward within 5 seconds"],
    });

    // Connecting the titled pitch itself AND connecting noteA -> noteB must both pass assertNativeBindings.
    connectorsMod.passLink(scene, pitch, noteA, { kind: "press", from: "right", to: "left", label: "Rules" });
    layout.connectRouted(scene, noteA, noteB, { bindings: true, label: "Next" });
    assertNativeBindings(scene.elements);

    // Icon must be placed automatically from scene.assetRegistry.
    const noteElements = noteA.elements;
    expect(noteElements.some((el: Record<string, unknown>) => el.type === "image")).toBe(true);

    // Every text element inside noteA must stay strictly within both horizontal AND vertical frame bounds
    // and never overlap vertically with the previous text element.
    const frame = noteElements[0];
    const texts = noteElements
      .filter((el: Record<string, unknown>) => el.type === "text")
      .sort((a: Record<string, number>, b: Record<string, number>) => a.y - b.y);

    expect(texts.length).toBe(4); // title + 3 bullets
    for (let i = 0; i < texts.length; i += 1) {
      const current = texts[i];
      expect(current.x).toBeGreaterThanOrEqual(frame.x);
      expect(current.x + current.width).toBeLessThanOrEqual(frame.x + frame.width + 1);
      expect(current.y).toBeGreaterThanOrEqual(frame.y);
      expect(current.y + current.height).toBeLessThanOrEqual(frame.y + frame.height + 1);
      if (i > 0) {
        const prev = texts[i - 1];
        expect(current.y).toBeGreaterThanOrEqual(prev.y + prev.height - 0.5);
      }
    }

    expect(noteA.bounds.height).toBeGreaterThan(noteB.bounds.height + 100);
    expect(SAMPLE_SVG).toContain("<svg");
  });
});
