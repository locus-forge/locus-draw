import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import {
  Asset,
  AssetRegistry,
  Scene,
  detectImageMimeType,
  loadConfiguredAssets,
  searchAssets,
  validateNativeBindings,
} from "../../src/index.js";
import { readProfile, resolveSettings, resolveSettingsSync } from "../../src/cli/settings.js";

const FOOTBALL_EXAMPLE_DIR = fileURLToPath(
  new URL("../../examples/custom-libraries/football-tactics", import.meta.url),
);
const FOOTBALL_PACK_DIR = join(FOOTBALL_EXAMPLE_DIR, "packs", "football");
const SCIENCE_PACK_DIR = fileURLToPath(
  new URL("../../examples/custom-libraries/science-pack", import.meta.url),
);
const HUMANITIES_PACK_DIR = fileURLToPath(
  new URL("../../examples/custom-libraries/humanities-pack", import.meta.url),
);
const BUSINESS_PACK_DIR = fileURLToPath(
  new URL("../../examples/custom-libraries/business-pack", import.meta.url),
);
const HEALTH_PACK_DIR = fileURLToPath(
  new URL("../../examples/custom-libraries/health-pack", import.meta.url),
);
const TRAVEL_PACK_DIR = fileURLToPath(
  new URL("../../examples/custom-libraries/travel-pack", import.meta.url),
);
const FOOTBALL_CREST_PNG = readFileSync(join(FOOTBALL_PACK_DIR, "team_crest.png"));
const CLI_ENTRY = fileURLToPath(new URL("../../src/bin/locus-draw.ts", import.meta.url));
const TSX_LOADER = createRequire(import.meta.url).resolve("tsx");

const SAMPLE_SVG = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" stroke="currentColor"><circle cx="12" cy="12" r="8"/></svg>',
  "utf8",
);
const SAMPLE_JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const SAMPLE_WEBP = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x1a, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
]);

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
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

async function diagnosticsOf(work: Promise<unknown>) {
  try {
    await work;
  } catch (error) {
    return (error as { diagnostics?: Array<Record<string, unknown>> }).diagnostics ?? [];
  }
  return [];
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("multi-format image embedding and Asset.mimeType", () => {
  it("detects PNG, JPEG, WebP, and SVG MIME types from magic bytes and extensions", () => {
    expect(detectImageMimeType(FOOTBALL_CREST_PNG)).toBe("image/png");
    expect(detectImageMimeType(SAMPLE_JPEG)).toBe("image/jpeg");
    expect(detectImageMimeType(SAMPLE_WEBP)).toBe("image/webp");
    expect(detectImageMimeType(SAMPLE_SVG)).toBe("image/svg+xml");
    expect(detectImageMimeType(Buffer.from([0x01, 0x02, 0x03]), "badge.png")).toBe("image/png");
    expect(detectImageMimeType(Buffer.from([0x01, 0x02, 0x03]), "photo.jpg")).toBe("image/jpeg");
    expect(detectImageMimeType(Buffer.from([0x01, 0x02, 0x03]), "art.webp")).toBe("image/webp");
    expect(detectImageMimeType(Buffer.from([0x01, 0x02, 0x03]))).toBe("image/svg+xml");
  });

  it("embeds SVG and raster images via embedImageData and embedImage while preserving embedSvg compatibility", () => {
    const dir = makeTempDir("locus-draw-img-");
    const pngPath = join(dir, "crest.png");
    const svgPath = join(dir, "ball.svg");
    writeFileSync(pngPath, FOOTBALL_CREST_PNG);
    writeFileSync(svgPath, SAMPLE_SVG);

    const scene = new Scene({ seed: 11 });
    const pngEl = scene.embedImage(pngPath, 10, 20, 48, 48);
    const jpegEl = scene.embedImageData(SAMPLE_JPEG, 70, 20, 48, 48);
    const webpEl = scene.embedImageData(SAMPLE_WEBP, 130, 20, 48, 48);
    const svgViaImage = scene.embedImage(svgPath, 190, 20, 24, 24);
    const svgLegacy = scene.embedSvg(svgPath, 230, 20, 24, 24);

    const pngFile = scene.files[String(pngEl.fileId)];
    const jpegFile = scene.files[String(jpegEl.fileId)];
    const webpFile = scene.files[String(webpEl.fileId)];
    const svgFile = scene.files[String(svgViaImage.fileId)];

    expect(String(pngEl.fileId)).toMatch(/^png_/);
    expect(pngFile.mimeType).toBe("image/png");
    expect(String(pngFile.dataURL)).toMatch(/^data:image\/png;base64,/);

    expect(String(jpegEl.fileId)).toMatch(/^jpeg_/);
    expect(jpegFile.mimeType).toBe("image/jpeg");

    expect(String(webpEl.fileId)).toMatch(/^webp_/);
    expect(webpFile.mimeType).toBe("image/webp");

    expect(String(svgLegacy.fileId)).toMatch(/^svg_/);
    expect(svgViaImage.fileId).toBe(svgLegacy.fileId);
    expect(svgFile.mimeType).toBe("image/svg+xml");
  });

  it("places both SVG (with optional tint) and PNG assets through Scene.placeAsset and placeAssetRect", () => {
    const dir = makeTempDir("locus-draw-place-");
    writeFileSync(join(dir, "jersey.svg"), SAMPLE_SVG);
    writeFileSync(join(dir, "crest.png"), FOOTBALL_CREST_PNG);

    const registry = AssetRegistry.fromDirectory(dir);
    expect(registry.resolve("jersey").mimeType).toBe("image/svg+xml");
    expect(registry.resolve("crest").mimeType).toBe("image/png");

    const scene = new Scene({ seed: 12, assetRegistry: registry });
    const svgEl = scene.placeAsset("jersey", 0, 0, 32, { tint: "#1d4ed8" });
    const pngEl = scene.placeAssetRect("crest", 50, 0, 64, 48);

    const svgDataUrl = String(scene.files[String(svgEl.fileId)].dataURL);
    const decodedSvg = Buffer.from(svgDataUrl.split(",")[1], "base64").toString("utf8");
    expect(decodedSvg).toContain('stroke="#1d4ed8"');
    expect(decodedSvg).not.toContain("currentColor");

    expect(scene.files[String(pngEl.fileId)].mimeType).toBe("image/png");
    expect(pngEl.width).toBe(64);
    expect(pngEl.height).toBe(48);

    const directAsset = new Asset("custom_png", "custom.png", FOOTBALL_CREST_PNG);
    expect(directAsset.mimeType).toBe("image/png");
    expect(directAsset.mime_type).toBe("image/png");
  });
});

describe("AssetRegistry.fromDirectory, loadPack, merge, and fromConfig", () => {
  it("loads .svg and .png by default in fromDirectory while preserving explicit pattern", () => {
    const dir = makeTempDir("locus-draw-dir-");
    writeFileSync(join(dir, "alpha.svg"), SAMPLE_SVG);
    writeFileSync(join(dir, "beta.png"), FOOTBALL_CREST_PNG);
    writeFileSync(join(dir, "notes.txt"), "ignore me", "utf8");

    const both = AssetRegistry.fromDirectory(dir);
    expect(both.ids()).toEqual(["alpha", "beta"]);
    expect(both.resolve("alpha").mimeType).toBe("image/svg+xml");
    expect(both.resolve("beta").mimeType).toBe("image/png");

    const svgOnly = AssetRegistry.fromDirectory(dir, "*.svg");
    expect(svgOnly.ids()).toEqual(["alpha"]);

    const pngOnly = AssetRegistry.fromDirectory(dir, "*.png");
    expect(pngOnly.ids()).toEqual(["beta"]);
  });

  it("merges registries with later-wins precedence and optional pack prefixes", () => {
    const dirA = makeTempDir("locus-draw-merge-a-");
    const dirB = makeTempDir("locus-draw-merge-b-");
    writeFileSync(join(dirA, "shared.svg"), '<svg xmlns="http://www.w3.org/2000/svg"><title>A</title></svg>');
    writeFileSync(join(dirA, "only_a.svg"), SAMPLE_SVG);
    writeFileSync(join(dirB, "shared.svg"), '<svg xmlns="http://www.w3.org/2000/svg"><title>B</title></svg>');
    writeFileSync(join(dirB, "only_b.png"), FOOTBALL_CREST_PNG);

    const regA = AssetRegistry.fromDirectory(dirA);
    const regB = AssetRegistry.fromDirectory(dirB);
    const merged = AssetRegistry.merge(
      AssetRegistry.bundled("core"),
      regA,
      { registry: regB, prefix: "custom" },
    );

    expect(merged.resolve("robot_agent").id).toBe("agents_robot_agent_01-01");
    expect(merged.resolve("only_a").id).toBe("only_a");
    expect(merged.resolve("shared").data.toString("utf8")).toContain("<title>B</title>");
    expect(merged.resolve("custom:shared").data.toString("utf8")).toContain("<title>B</title>");
    expect(merged.resolve("custom:only_b").mimeType).toBe("image/png");

    const isolated = AssetRegistry.merge(
      regA,
      { registry: regB, prefix: "ns", includeUnprefixed: false },
    );
    expect(isolated.resolve("shared").data.toString("utf8")).toContain("<title>A</title>");
    expect(isolated.resolve("ns:shared").data.toString("utf8")).toContain("<title>B</title>");
    expect(() => isolated.resolve("only_b")).toThrow(/Unknown asset id/);
    expect(isolated.resolve("ns:only_b").mimeType).toBe("image/png");
  });

  it("loads normalized SVG pins from a lightweight manifest and rejects invalid edges", () => {
    const dir = makeTempDir("draw-asset-pins-");
    writeFileSync(join(dir, "package.svg"), SAMPLE_SVG);
    const manifest = (u: number) => writeFileSync(join(dir, "manifest.json"), JSON.stringify({
      assets: [{ id: "package", filename: "package.svg", ports: { send: { side: "right", u, v: 0.2 } } }],
    }));
    manifest(1);
    const scene = new Scene({ assetRegistry: AssetRegistry.loadPack(dir) });
    expect(scene.svgComponent("package").port("send").endpoint).toEqual({ side: "right", slot: 0.2 });
    manifest(0.8);
    expect(() => AssetRegistry.loadPack(dir)).toThrow(/send/);
  });

  it("loads both manifest-backed packs and directory-only packs", () => {
    const football = AssetRegistry.loadPack(FOOTBALL_PACK_DIR, { pack: "football" });
    expect(football.ids()).toContain("player_jersey");
    expect(football.ids()).toContain("team_crest");
    expect(football.resolve("whistle").id).toBe("referee_whistle");
    expect(football.resolve("crest").mimeType).toBe("image/png");

    const plainDir = makeTempDir("locus-draw-plain-pack-");
    mkdirSync(join(plainDir, "svg"), { recursive: true });
    writeFileSync(join(plainDir, "svg", "corner_flag.svg"), SAMPLE_SVG);
    writeFileSync(join(plainDir, "club_logo.png"), FOOTBALL_CREST_PNG);

    const plain = AssetRegistry.loadPack(plainDir, { pack: "plain" });
    expect(plain.ids()).toEqual(["club_logo", "corner_flag"]);
    expect(plain.resolve("club_logo").mimeType).toBe("image/png");
    expect(plain.resolve("corner_flag").mimeType).toBe("image/svg+xml");
  });
});

describe("settings schema for assetPacks and libraries", () => {
  it("resolves, expands ~/, and merges project over user assetPacks and libraries", async () => {
    const root = makeTempDir("locus-draw-settings-");
    const home = join(root, "home");
    const project = join(root, "project");
    mkdirSync(join(home, ".locus-draw"), { recursive: true });
    mkdirSync(join(home, "shared-packs", "football"), { recursive: true });
    mkdirSync(join(home, "shared-packs", "personal"), { recursive: true });
    mkdirSync(join(project, ".git"), { recursive: true });
    mkdirSync(join(project, ".locus"), { recursive: true });
    mkdirSync(join(project, "packs", "football"), { recursive: true });

    writeFileSync(
      join(home, ".locus-draw", "settings.json"),
      JSON.stringify({
        method: "js",
        assetPacks: [
          { name: "football", path: "~/shared-packs/football" },
          { name: "personal", path: "~/shared-packs/personal" },
        ],
        libraries: [
          { name: "tactics", path: "~/shared-packs/user-cards.mjs", description: "User helpers" },
          { name: "notes", path: "./notes-guide.md" },
        ],
      }),
    );

    writeFileSync(
      join(project, ".locus", "locus.draw.json"),
      JSON.stringify({
        style: "handwritten",
        assetPacks: [
          { name: "football", path: "../packs/football" },
        ],
        libraries: [
          { name: "tactics", path: "../packs/cards.mjs", description: "Project helpers" },
        ],
      }),
    );

    const resolved = await resolveSettings({ start: project, home });
    const resolvedSync = resolveSettingsSync({ start: project, home });
    expect(resolvedSync).toEqual(resolved);

    expect(resolved.assetPacks).toEqual([
      {
        name: "football",
        path: "../packs/football",
        dir: join(project, "packs", "football"),
        source: "project",
        profilePath: join(project, ".locus", "locus.draw.json"),
      },
      {
        name: "personal",
        path: "~/shared-packs/personal",
        dir: join(home, "shared-packs", "personal"),
        source: "user",
        profilePath: join(home, ".locus-draw", "settings.json"),
      },
    ]);

    expect(resolved.libraries).toEqual([
      {
        name: "tactics",
        path: "../packs/cards.mjs",
        file: join(project, "packs", "cards.mjs"),
        format: "legacy-file",
        discovery: "explicit",
        description: "Project helpers",
        source: "project",
        profilePath: join(project, ".locus", "locus.draw.json"),
      },
      {
        name: "notes",
        path: "./notes-guide.md",
        file: join(home, ".locus-draw", "notes-guide.md"),
        format: "legacy-file",
        discovery: "explicit",
        source: "user",
        profilePath: join(home, ".locus-draw", "settings.json"),
      },
    ]);

    // Verify loadConfiguredAssets respects project > user > bundled precedence.
    writeFileSync(join(home, "shared-packs", "football", "icon.svg"), '<svg xmlns="http://www.w3.org/2000/svg"><title>User</title></svg>');
    writeFileSync(join(home, "shared-packs", "personal", "star.svg"), SAMPLE_SVG);
    writeFileSync(join(project, "packs", "football", "icon.svg"), '<svg xmlns="http://www.w3.org/2000/svg"><title>Project</title></svg>');

    const configured = await loadConfiguredAssets({ start: project, home });
    expect(configured.resolve("football:icon").data.toString("utf8")).toContain("<title>Project</title>");
    expect(configured.resolve("personal:star").id).toBe("star");
    expect(configured.resolve("robot_agent").id).toBe("agents_robot_agent_01-01");
  });

  it("refuses invalid assetPacks and libraries with SETTINGS_INVALID and JSON pointers", async () => {
    const root = makeTempDir("locus-draw-settings-bad-");
    const home = join(root, "home");
    const project = join(root, "project");
    mkdirSync(home, { recursive: true });
    mkdirSync(join(project, ".git"), { recursive: true });
    mkdirSync(join(project, ".locus"), { recursive: true });
    const profilePath = join(project, ".locus", "locus.draw.json");

    const badCases: Array<[unknown, string]> = [
      [{ assetPacks: "not-an-array" }, "/assetPacks"],
      [{ assetPacks: [123] }, "/assetPacks/0"],
      [{ assetPacks: [{ name: "bad name", path: "./p" }] }, "/assetPacks/0/name"],
      [{ assetPacks: [{ name: "core", path: "./p" }] }, "/assetPacks/0/name"],
      [{ assetPacks: [{ name: "trading", path: "./p" }] }, "/assetPacks/0/name"],
      [{ assetPacks: [{ name: "general", path: "./p" }] }, "/assetPacks/0/name"],
      [{ assetPacks: [{ name: "tech", path: "./p" }] }, "/assetPacks/0/name"],
      [{ assetPacks: [{ name: "all", path: "./p" }] }, "/assetPacks/0/name"],
      [{ assetPacks: [{ name: "dup", path: "./a" }, { name: "dup", path: "./b" }] }, "/assetPacks/1/name"],
      [{ assetPacks: [{ name: "ok", path: "" }] }, "/assetPacks/0/path"],
      [{ assetPacks: [{ name: "ok", path: "./p", extra: true }] }, "/assetPacks/0/extra"],
      [{ libraries: {} }, "/libraries"],
      [{ libraries: [{ name: "", path: "./cards.mjs" }] }, "/libraries/0/name"],
      [{ libraries: [{ name: "dup", path: "./a.mjs" }, { name: "dup", path: "./b.mjs" }] }, "/libraries/1/name"],
      [{ libraries: [{ name: "cards", path: "" }] }, "/libraries/0/path"],
      [{ libraries: [{ name: "cards", path: "./cards.mjs", description: "  " }] }, "/libraries/0/description"],
      [{ libraries: [{ name: "cards", path: "./cards.mjs", unknown: 1 }] }, "/libraries/0/unknown"],
    ];

    for (const [doc, expectedPointer] of badCases) {
      writeFileSync(profilePath, JSON.stringify(doc));
      const diagnostics = await diagnosticsOf(resolveSettings({ start: project, home }));
      expect(diagnostics, JSON.stringify(doc)).toEqual([
        expect.objectContaining({
          code: "SETTINGS_INVALID",
          path: expectedPointer,
          sourcePath: profilePath,
          severity: "error",
        }),
      ]);
    }
  });
});

describe("CLI locus-draw assets with configured user packs", () => {
  it("lists, inspects, and searches configured manifest-backed and directory-only packs alongside bundled packs", () => {
    const root = makeTempDir("locus-draw-cli-packs-");
    const home = join(root, "home");
    const project = join(root, "project");
    const rawPackDir = join(project, "raw-icons");
    mkdirSync(home, { recursive: true });
    mkdirSync(join(project, ".git"), { recursive: true });
    mkdirSync(join(project, ".locus"), { recursive: true });
    mkdirSync(rawPackDir, { recursive: true });
    writeFileSync(join(rawPackDir, "corner_flag.svg"), SAMPLE_SVG);
    writeFileSync(join(rawPackDir, "club_badge.png"), FOOTBALL_CREST_PNG);

    writeFileSync(
      join(project, ".locus", "locus.draw.json"),
      JSON.stringify({
        assetPacks: [
          { name: "football", path: FOOTBALL_PACK_DIR },
          { name: "pitch_raw", path: "../raw-icons" },
        ],
      }),
    );

    const packsRun = runCli(project, home, "assets", "packs", "--json");
    expect(packsRun.status, packsRun.stderr).toBe(0);
    expect(JSON.parse(packsRun.stdout)).toEqual(["core", "trading", "general", "tech", "football", "pitch_raw"]);

    const listRun = runCli(project, home, "assets", "--pack", "football", "list", "--json");
    expect(listRun.status, listRun.stderr).toBe(0);
    const listItems = JSON.parse(listRun.stdout) as Array<{ id: string; mimeType: string }>;
    expect(listItems.find((item) => item.id === "team_crest")?.mimeType).toBe("image/png");
    expect(listItems.find((item) => item.id === "player_jersey")?.mimeType).toBe("image/svg+xml");

    const showRun = runCli(project, home, "assets", "--pack", "football", "show", "whistle");
    expect(showRun.status, showRun.stderr).toBe(0);
    expect(JSON.parse(showRun.stdout)).toMatchObject({
      id: "referee_whistle",
      mimeType: "image/svg+xml",
    });

    const groupsRun = runCli(project, home, "assets", "--pack", "football", "groups", "--json");
    expect(groupsRun.status, groupsRun.stderr).toBe(0);
    expect(JSON.parse(groupsRun.stdout)).toMatchObject({
      players: ["player_jersey", "goalkeeper_gloves", "football_cleat", "captain_armband"],
      club: ["stadium", "team_crest"],
    });

    // Search a manifest-backed custom pack.
    const searchFootball = runCli(project, home, "assets", "search", "whistle", "--pack", "football", "--json");
    expect(searchFootball.status, searchFootball.stderr).toBe(0);
    const footballHits = JSON.parse(searchFootball.stdout);
    expect(footballHits[0].result).toMatchObject({
      pack: "football",
      id: "referee_whistle",
    });

    // Search a directory-only pack without manifest.json.
    const searchRaw = runCli(project, home, "assets", "search", "corner", "flag", "--pack", "pitch_raw", "--json");
    expect(searchRaw.status, searchRaw.stderr).toBe(0);
    const rawHits = JSON.parse(searchRaw.stdout);
    expect(rawHits[0].result).toMatchObject({
      pack: "pitch_raw",
      id: "corner_flag",
    });

    // Search across all packs (bundled + custom) finds custom assets and keeps bundled searchAssets intact.
    const searchAll = runCli(project, home, "assets", "search", "goalkeeper", "--json");
    expect(searchAll.status, searchAll.stderr).toBe(0);
    const allHits = JSON.parse(searchAll.stdout);
    expect(allHits[0].result).toMatchObject({
      pack: "football",
      id: "goalkeeper_gloves",
    });

    // Bundled searchAssets API stays strictly scoped to bundled packs.
    expect(searchAssets("human approval", { limit: 1 })[0]?.pack).toBe("core");
  }, 60_000);
});

describe("football tactics runnable user-library example", () => {
  it("produces a valid Excalidraw scene with embedded custom SVG and PNG files and valid bindings", async () => {
    const outDir = makeTempDir("locus-draw-football-out-");
    const outFile = join(outDir, "433-pressing.excalidraw");
    const script = join(FOOTBALL_EXAMPLE_DIR, "examples", "pressing-433.mjs");

    const run = spawnSync(process.execPath, [script, outFile], {
      cwd: process.cwd(),
      encoding: "utf8",
    });
    expect(run.status, run.stderr).toBe(0);

    const scene = JSON.parse(readFileSync(outFile, "utf8"));
    expect(scene.type).toBe("excalidraw");
    expect(scene.elements.length).toBeGreaterThan(50);

    const files = Object.values(scene.files) as Array<{ mimeType: string; dataURL: string }>;
    expect(files.some((file) => file.mimeType === "image/png" && file.dataURL.startsWith("data:image/png;base64,"))).toBe(true);
    expect(files.some((file) => file.mimeType === "image/svg+xml" && file.dataURL.startsWith("data:image/svg+xml;base64,"))).toBe(true);

    // Check monochrome SVG tinting applied to player jerseys.
    const decodedSvgs = files
      .filter((file) => file.mimeType === "image/svg+xml")
      .map((file) => Buffer.from(file.dataURL.split(",")[1], "base64").toString("utf8"));
    expect(decodedSvgs.some((svg) => /(?:fill|stroke)="#1d4ed8"/.test(svg))).toBe(true);
    expect(decodedSvgs.some((svg) => /(?:fill|stroke)="#dc2626"/.test(svg))).toBe(true);

    // Verify upgraded football pack exposes all 16 monochrome SVGs + 1 PNG crest.
    const footballPack = AssetRegistry.loadPack(FOOTBALL_PACK_DIR, { pack: "football" });
    expect(footballPack.ids()).toHaveLength(17);
    expect(footballPack.resolve("corner_flag").mimeType).toBe("image/svg+xml");
    expect(footballPack.resolve("captain_armband").mimeType).toBe("image/svg+xml");
    expect(footballPack.resolve("stopwatch").mimeType).toBe("image/svg+xml");
    expect(footballPack.resolve("team_crest").mimeType).toBe("image/png");

    // Check native Excalidraw arrow bindings are valid.
    expect(validateNativeBindings(scene.elements)).toEqual({ valid: true, issues: [] });

    // Check locus.draw.example.json is a valid single-entry profile.
    const exampleProfile = await readProfile(resolve(FOOTBALL_EXAMPLE_DIR, "locus.draw.example.json"));
    expect(exampleProfile).toMatchObject({
      method: "js",
      style: "handwritten",
      libraries: [{ name: "football-tactics" }],
    });
  }, 60_000);
});

describe("external science and humanities packs", () => {
  it("loads, searches, filters kebab-case groups, and tints SVGs from science-pack and humanities-pack", () => {
    const science = AssetRegistry.loadPack(SCIENCE_PACK_DIR, { pack: "science" });
    const humanities = AssetRegistry.loadPack(HUMANITIES_PACK_DIR, { pack: "humanities" });

    expect(science.ids()).toHaveLength(64);
    expect(humanities.ids()).toHaveLength(64);
    expect(science.resolve("inductor-coil").data.toString("utf8")).toContain("<title>Inductor coil</title>");
    expect(science.resolve("prism-optics").data.toString("utf8")).toContain("<title>Prism optics</title>");
    expect(humanities.resolve("emotion-spectrum").data.toString("utf8")).toContain("<title>Emotion spectrum</title>");
    expect(humanities.resolve("ship-of-theseus").data.toString("utf8")).toContain("<title>Ship of Theseus</title>");

    // Verify scene tinting on external monochrome SVGs.
    const scene = new Scene({ seed: 99, assetRegistry: science });
    const el = scene.placeAsset("dna-helix", 20, 20, 32, { tint: "#0f766e" });
    const decoded = Buffer.from(String(scene.files[String(el.fileId)].dataURL).split(",")[1], "base64").toString("utf8");
    expect(decoded).toContain('fill="#0f766e"');
    expect(decoded).not.toContain("currentColor");

    // Wire both external packs into settings and exercise CLI list/search with kebab-case --group.
    const root = makeTempDir("locus-draw-ext-packs-");
    const home = join(root, "home");
    const project = join(root, "project");
    mkdirSync(home, { recursive: true });
    mkdirSync(join(project, ".git"), { recursive: true });
    mkdirSync(join(project, ".locus"), { recursive: true });
    writeFileSync(
      join(project, ".locus", "locus.draw.json"),
      JSON.stringify({
        assetPacks: [
          { name: "science", path: SCIENCE_PACK_DIR },
          { name: "humanities", path: HUMANITIES_PACK_DIR },
        ],
      }),
    );

    const sciList = runCli(project, home, "assets", "--pack", "science", "list", "--group", "physics-mechanics-em", "--limit", "16", "--offset", "0");
    expect(sciList.status, sciList.stderr).toBe(0);
    expect(sciList.stdout).toContain("science:inductor-coil  Inductor coil");
    expect(sciList.stdout).toContain("Showing 1-16 of 16");

    const humSearch = runCli(project, home, "assets", "search", "emotion", "--pack", "humanities", "--group", "psychology-emotion-social", "--limit", "3");
    expect(humSearch.status, humSearch.stderr).toBe(0);
    expect(humSearch.stdout).toContain("humanities:emotion-spectrum [psychology-emotion-social] — Emotion spectrum:");
  }, 60_000);
});

describe("external business, health, and travel packs", () => {
  it("loads all 3 packs (64 icons, 4 groups of 16), validates SVG hygiene, resolves acronyms, and verifies habit-tracker 2x2 geometry", () => {
    const packSpecs = [
      {
        name: "business",
        dir: BUSINESS_PACK_DIR,
        groups: ["product-teams", "sales-marketing", "company-finance", "personal-finance"],
      },
      {
        name: "health",
        dir: HEALTH_PACK_DIR,
        groups: ["care", "body-vitals", "nutrition", "fitness-recovery"],
      },
      {
        name: "travel",
        dir: TRAVEL_PACK_DIR,
        groups: ["transport", "documents-luggage", "navigation", "stay-visit"],
      },
    ] as const;

    const cyrillicRe = /[\u0400-\u04FF]/;

    for (const spec of packSpecs) {
      const manifestRaw = readFileSync(join(spec.dir, "manifest.json"), "utf8");
      const readmeRaw = readFileSync(join(spec.dir, "README.md"), "utf8");
      expect(cyrillicRe.test(manifestRaw), `${spec.name} manifest Cyrillic`).toBe(false);
      expect(cyrillicRe.test(readmeRaw), `${spec.name} README Cyrillic`).toBe(false);

      const registry = AssetRegistry.loadPack(spec.dir, { pack: spec.name });
      expect(registry.ids()).toHaveLength(64);

      const groups = registry.groups();
      expect(Object.keys(groups)).toEqual([...spec.groups]);
      for (const group of spec.groups) {
        expect(groups[group], `${spec.name}:${group}`).toHaveLength(16);
      }

      for (const id of registry.ids()) {
        expect(id).not.toMatch(/^pack-/);
        const asset = registry.resolve(id);
        const svg = asset.data.toString("utf8");
        expect(svg, `${spec.name}:${id} viewBox`).toContain('viewBox="0 0 512 512"');
        expect(svg, `${spec.name}:${id} currentColor`).toContain("currentColor");
        expect(cyrillicRe.test(svg), `${spec.name}:${id} Cyrillic`).toBe(false);
      }
    }

    // Verify the 4 polished <desc> wordings and habit-tracker 2x2 geometry.
    const business = AssetRegistry.loadPack(BUSINESS_PACK_DIR, { pack: "business" });
    const health = AssetRegistry.loadPack(HEALTH_PACK_DIR, { pack: "health" });
    expect(business.resolve("support-ticket").data.toString("utf8")).toContain(
      "<desc>A notched ticket framing a large headset.</desc>",
    );
    expect(business.resolve("acquisition-cost").data.toString("utf8")).toContain(
      "<desc>A price tag with a large customer bust centered inside it.</desc>",
    );
    expect(business.resolve("emergency-fund").data.toString("utf8")).toContain(
      "<desc>A money pouch with a life ring centered on its front.</desc>",
    );
    expect(health.resolve("meal-prep").data.toString("utf8")).toContain(
      "<desc>A wide open lunchbox divided into two compartments with a raised lid.</desc>",
    );

    const habitSvg = health.resolve("habit-tracker").data.toString("utf8");
    expect(habitSvg).toContain("<desc>A two-by-two grid of four square checkboxes with three checked.</desc>");
    const habitPath = habitSvg.match(/d="([^"]+)"/)?.[1] ?? "";
    expect(habitPath.length).toBeGreaterThan(200);
    // Extract M/L/H/V coordinate extents from the 2x2 rounded-rect outer vertices.
    const xCoords: number[] = [];
    const yCoords: number[] = [];
    for (const m of habitPath.matchAll(/[ML]\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g)) {
      xCoords.push(Number(m[1]));
      yCoords.push(Number(m[2]));
    }
    for (const m of habitPath.matchAll(/H\s*(-?\d+(?:\.\d+)?)/g)) {
      xCoords.push(Number(m[1]));
    }
    for (const m of habitPath.matchAll(/V\s*(-?\d+(?:\.\d+)?)/g)) {
      yCoords.push(Number(m[1]));
    }
    const width = Math.max(...xCoords) - Math.min(...xCoords);
    const height = Math.max(...yCoords) - Math.min(...yCoords);
    const aspectRatio = Math.max(width, height) / Math.min(width, height);
    expect(width).toBeGreaterThan(280);
    expect(height).toBeGreaterThan(280);
    expect(aspectRatio).toBeLessThan(1.15);

    // Wire all three packs into settings and verify CLI kebab-case --group filtering & acronym searches.
    const root = makeTempDir("locus-draw-bht-packs-");
    const home = join(root, "home");
    const project = join(root, "project");
    mkdirSync(home, { recursive: true });
    mkdirSync(join(project, ".git"), { recursive: true });
    mkdirSync(join(project, ".locus"), { recursive: true });
    writeFileSync(
      join(project, ".locus", "locus.draw.json"),
      JSON.stringify({
        assetPacks: [
          { name: "business", path: BUSINESS_PACK_DIR },
          { name: "health", path: HEALTH_PACK_DIR },
          { name: "travel", path: TRAVEL_PACK_DIR },
        ],
      }),
    );

    const bizList = runCli(project, home, "assets", "--pack", "business", "list", "--group", "company-finance", "--limit", "16", "--offset", "0");
    expect(bizList.status, bizList.stderr).toBe(0);
    expect(bizList.stdout).toContain("Showing 1-16 of 16");
    expect(bizList.stdout).toContain("business:cash-flow");

    const healthList = runCli(project, home, "assets", "--pack", "health", "list", "--group", "fitness-recovery", "--limit", "16", "--offset", "0");
    expect(healthList.status, healthList.stderr).toBe(0);
    expect(healthList.stdout).toContain("Showing 1-16 of 16");
    expect(healthList.stdout).toContain("health:habit-tracker");

    const travelList = runCli(project, home, "assets", "--pack", "travel", "list", "--group", "documents-luggage", "--limit", "16", "--offset", "0");
    expect(travelList.status, travelList.stderr).toBe(0);
    expect(travelList.stdout).toContain("Showing 1-16 of 16");
    expect(travelList.stdout).toContain("travel:boarding-pass");

    const acronymCases: Array<[string, string, string]> = [
      ["mrr", "business", "monthly-recurring-revenue"],
      ["sla", "business", "service-level-agreement"],
      ["cac", "business", "acquisition-cost"],
      ["okr", "business", "objectives-results"],
      ["clv", "business", "customer-lifetime-value"],
      ["po", "business", "purchase-order"],
      ["spo2", "health", "oxygen-saturation"],
      ["ecg", "health", "heart-rate"],
      ["bp", "health", "blood-pressure"],
      ["rx", "health", "prescription"],
      ["gps", "travel", "gps-offline"],
      ["sim", "travel", "sim-card"],
      ["atm", "travel", "travel-atm"],
      ["ev", "travel", "charging-station"],
    ];

    for (const [query, pack, expectedId] of acronymCases) {
      const searchRun = runCli(project, home, "assets", "search", query, "--pack", pack, "--limit", "3", "--json");
      expect(searchRun.status, `${query} in ${pack}: ${searchRun.stderr}`).toBe(0);
      const hits = JSON.parse(searchRun.stdout) as Array<{ result: { pack: string; id: string } }>;
      expect(hits[0]?.result, `acronym ${query}`).toMatchObject({ pack, id: expectedId });
    }
  }, 90_000);
});
