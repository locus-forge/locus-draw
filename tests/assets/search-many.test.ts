import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const customPackSpies = vi.hoisted(() => ({
  loadCustomPack: vi.fn(),
}));

const settingsSpies = vi.hoisted(() => ({
  resolveSettingsSync: vi.fn(),
}));

const catalogSpies = vi.hoisted(() => ({
  validateBundledCatalog: vi.fn(),
}));

vi.mock("../../src/assets/customPack.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../src/assets/customPack.js")>();
  customPackSpies.loadCustomPack.mockImplementation(actual.loadCustomPack);
  return {
    ...actual,
    loadCustomPack: customPackSpies.loadCustomPack,
  };
});

vi.mock("../../src/cli/settings.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../src/cli/settings.js")>();
  settingsSpies.resolveSettingsSync.mockImplementation(actual.resolveSettingsSync);
  return {
    ...actual,
    resolveSettingsSync: settingsSpies.resolveSettingsSync,
  };
});

vi.mock("../../src/assets/catalog.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../src/assets/catalog.js")>();
  catalogSpies.validateBundledCatalog.mockImplementation(actual.validateBundledCatalog);
  return {
    ...actual,
    validateBundledCatalog: catalogSpies.validateBundledCatalog,
  };
});

import { assetsMain } from "../../src/assets/registry.js";
import type {
  AssetDescriptor,
  AssetLocalizedTerms,
  AssetLocalizedText,
  AssetManifestV2,
  AssetManifestV3,
  AssetsCliContext,
  CustomAssetDescriptor,
  GroupedAssetSearchMatch,
  GroupedAssetSearchResult,
} from "../../src/assets/registry.js";

const FOOTBALL_PACK_DIR = fileURLToPath(
  new URL("../../examples/custom-libraries/football-tactics/packs/football", import.meta.url),
);
const SCIENCE_PACK_DIR = fileURLToPath(
  new URL("../../examples/custom-libraries/science-pack", import.meta.url),
);
const CLI_ENTRY = fileURLToPath(new URL("../../src/bin/locus-draw.ts", import.meta.url));
const TSX_LOADER = createRequire(import.meta.url).resolve("tsx");

const SAMPLE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" stroke="currentColor"><circle cx="12" cy="12" r="8"/></svg>';

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function makeProject(
  assetPacks: Array<{ name: string; path: string }> = [],
): { root: string; project: string; home: string } {
  const root = makeTempDir("locus-draw-search-many-");
  const home = join(root, "home");
  const project = join(root, "project");
  mkdirSync(home, { recursive: true });
  mkdirSync(join(project, ".git"), { recursive: true });
  mkdirSync(join(project, ".locus"), { recursive: true });
  writeFileSync(
    join(project, ".locus", "locus.draw.json"),
    JSON.stringify({ assetPacks }, null, 2),
    "utf8",
  );
  return { root, project, home };
}

function invokeAssets(
  args: string[],
  context: Omit<AssetsCliContext, "stdout" | "stderr"> = {},
): { status: number; stdout: string; stderr: string } {
  const stdoutChunks: string[] = [];
  const stderrChunks: string[] = [];
  const status = assetsMain(args, {
    ...context,
    stdout: (text) => {
      stdoutChunks.push(text);
    },
    stderr: (text) => {
      stderrChunks.push(text);
    },
  });
  return {
    status,
    stdout: stdoutChunks.join(""),
    stderr: stderrChunks.join("\n"),
  };
}

function runAssetsCliSubprocess(
  cwd: string,
  home: string,
  args: string[],
) {
  return spawnSync(process.execPath, ["--import", TSX_LOADER, CLI_ENTRY, "assets", ...args], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, HOME: home, USERPROFILE: home },
  });
}

interface SingleSearchJsonItem {
  result: {
    id: string;
    pack: string;
    score: number;
    reasons: unknown[];
    catalog_sha256: string;
  };
  descriptor: AssetDescriptor | CustomAssetDescriptor;
}

function projectSingleToGrouped(items: readonly SingleSearchJsonItem[]): GroupedAssetSearchMatch[] {
  return items.map(({ result, descriptor }) => ({
    pack: result.pack,
    id: result.id,
    qualifiedId: `${result.pack}:${result.id}`,
    group: descriptor.group || "",
    label: (descriptor.label ?? "").trim() || (descriptor.name ?? "").trim() || result.id,
    description: (descriptor.description ?? "").trim(),
  }));
}

beforeEach(() => {
  customPackSpies.loadCustomPack.mockClear();
  settingsSpies.resolveSettingsSync.mockClear();
  catalogSpies.validateBundledCatalog.mockClear();
});

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("assets registry schema exports", () => {
  it("exports AssetManifestV3 alongside deprecated v2 and localized compatibility types", () => {
    const localizedText: AssetLocalizedText = { en: "Example", ru: "" };
    const localizedTerms: AssetLocalizedTerms = { en: ["example"], ru: [] };
    const v2Shape: Pick<AssetManifestV2, "schema_version" | "taxonomy_version" | "pack"> = {
      schema_version: 2,
      taxonomy_version: 1,
      pack: "core",
    };
    const v3Shape: Pick<AssetManifestV3, "schema_version" | "taxonomy_version" | "pack"> = {
      schema_version: 3,
      taxonomy_version: 1,
      pack: "core",
    };

    expect(localizedText.en).toBe("Example");
    expect(localizedTerms.en).toEqual(["example"]);
    expect(v2Shape.schema_version).toBe(2);
    expect(v3Shape.schema_version).toBe(3);
  });
});

describe("assets search-many compact output, ordering, duplicates, misses, and fallbacks", () => {
  it("returns ordered compact JSON groups with exact fields, duplicates, misses, and default limit 3", () => {
    const { project, home } = makeProject();
    const queries = [
      "load balancer",
      "database sql",
      "message queue",
      "load balancer",
      "zzqxwvutprm qxjkvz",
      "database",
    ];
    const run = invokeAssets(["search-many", ...queries, "--json"], { project, home });
    expect(run.status, run.stderr).toBe(0);
    expect(run.stderr).toBe("");

    const groups = JSON.parse(run.stdout) as GroupedAssetSearchResult[];
    expect(groups).toHaveLength(queries.length);
    expect(groups.map((entry) => entry.query)).toEqual(queries);

    // Expected top hits for the canonical three-concept scenario.
    expect(groups[0].matches[0]?.qualifiedId).toBe("tech:load-balancer");
    expect(groups[1].matches[0]?.qualifiedId).toBe("tech:database-sql");
    expect(groups[2].matches[0]?.qualifiedId).toBe("core:arch_message_queue_03-07");

    // Duplicate query preserves identical ordered matches.
    expect(groups[3].matches).toEqual(groups[0].matches);

    // Miss produces an empty matches array.
    expect(groups[4]).toEqual({
      query: "zzqxwvutprm qxjkvz",
      matches: [],
    });

    // Default limit is 3 per query (broad query has >3 matches in catalog).
    expect(groups[5].matches).toHaveLength(3);

    // Verify exact keys on every group and every match (no raw descriptors, digests, provenance, or score dumps).
    for (const group of groups) {
      expect(Object.keys(group).sort()).toEqual(["matches", "query"]);
      expect(group.matches.length).toBeLessThanOrEqual(3);
      for (const match of group.matches) {
        expect(Object.keys(match).sort()).toEqual([
          "description",
          "group",
          "id",
          "label",
          "pack",
          "qualifiedId",
        ]);
        expect(match.qualifiedId).toBe(`${match.pack}:${match.id}`);
        expect(match.id).not.toContain(":");
        expect(typeof match.group).toBe("string");
        expect(match.label.length).toBeGreaterThan(0);
        expect(typeof match.description).toBe("string");
      }
    }

    // Confirm raw metadata tokens do not leak into JSON output.
    expect(run.stdout).not.toContain("catalog_sha256");
    expect(run.stdout).not.toContain("svg_sha256");
    expect(run.stdout).not.toContain("provenance");
    expect(run.stdout).not.toContain("\"reasons\"");
    expect(run.stdout).not.toContain("\"score\"");
  });

  it("formats compact text sections for hits, duplicates, and misses without scores or Russian labels", () => {
    const { project, home } = makeProject();
    const run = invokeAssets(
      ["search-many", "load balancer", "zzqxwvutprm miss", "load balancer", "--pack", "tech", "--limit", "1"],
      { project, home },
    );
    expect(run.status, run.stderr).toBe(0);
    expect(run.stderr).toBe("");

    const sections = run.stdout.trim().split("\n\n");
    expect(sections).toHaveLength(3);
    expect(sections[0]).toContain("Query: load balancer\n1. tech:load-balancer [backend-cloud-net] — Load balancer:");
    expect(sections[1]).toBe("Query: zzqxwvutprm miss\nNo matching assets.");
    expect(sections[2]).toBe(sections[0]);
    expect(run.stdout).not.toContain("(score ");
    expect(run.stdout).not.toContain("RU:");
  });

  it("uses the same label fallback as text search and empty string when description is absent", () => {
    const customDir = makeTempDir("locus-draw-sparse-pack-");
    writeFileSync(join(customDir, "plain_beacon.svg"), SAMPLE_SVG, "utf8");
    writeFileSync(
      join(customDir, "manifest.json"),
      JSON.stringify({
        pack: "sparse",
        assets: [
          {
            id: "plain_beacon",
            filename: "plain_beacon.svg",
            name: "beacon_name",
            group: "signals",
            keywords: ["beacon"],
          },
        ],
      }),
      "utf8",
    );

    const { project, home } = makeProject([{ name: "sparse", path: customDir }]);

    const singleText = invokeAssets(["search", "beacon", "--pack", "sparse", "--limit", "1"], { project, home });
    const manyText = invokeAssets(["search-many", "beacon", "--pack", "sparse", "--limit", "1"], { project, home });
    const manyJson = invokeAssets(["search-many", "beacon", "--pack", "sparse", "--limit", "1", "--json"], { project, home });

    expect(singleText.status, singleText.stderr).toBe(0);
    expect(manyText.status, manyText.stderr).toBe(0);
    expect(manyJson.status, manyJson.stderr).toBe(0);

    expect(singleText.stdout.trim()).toBe("1. sparse:plain_beacon [signals] — Beacon Name");
    expect(manyText.stdout.trim()).toBe("Query: beacon\n1. sparse:plain_beacon [signals] — Beacon Name");

    const parsed = JSON.parse(manyJson.stdout) as GroupedAssetSearchResult[];
    expect(parsed).toEqual([
      {
        query: "beacon",
        matches: [
          {
            pack: "sparse",
            id: "plain_beacon",
            qualifiedId: "sparse:plain_beacon",
            group: "signals",
            label: "Beacon Name",
            description: "",
          },
        ],
      },
    ]);

    // Also verify fallback when a loaded descriptor carries an empty label string.
    const loadedBase = customPackSpies.loadCustomPack.mock.results.at(-1)?.value as {
      pack: string;
      dir: string;
      digest: string;
      assets: Array<{ descriptor: CustomAssetDescriptor } & Record<string, unknown>>;
    };
    const emptyLabelPack = {
      ...loadedBase,
      assets: loadedBase.assets.map((asset) => ({
        ...asset,
        descriptor: {
          ...asset.descriptor,
          label: "",
          description: "",
        },
      })),
    };
    customPackSpies.loadCustomPack.mockReturnValueOnce(emptyLabelPack);
    const singleFallback = invokeAssets(["search", "beacon", "--pack", "sparse", "--limit", "1"], { project, home });
    customPackSpies.loadCustomPack.mockReturnValueOnce(emptyLabelPack);
    const manyFallback = invokeAssets(["search-many", "beacon", "--pack", "sparse", "--limit", "1", "--json"], { project, home });

    expect(singleFallback.status, singleFallback.stderr).toBe(0);
    expect(manyFallback.status, manyFallback.stderr).toBe(0);
    expect(singleFallback.stdout.trim()).toBe("1. sparse:plain_beacon [signals] — beacon_name");
    expect(JSON.parse(manyFallback.stdout)).toEqual([
      {
        query: "beacon",
        matches: [
          {
            pack: "sparse",
            id: "plain_beacon",
            qualifiedId: "sparse:plain_beacon",
            group: "signals",
            label: "beacon_name",
            description: "",
          },
        ],
      },
    ]);
  });
});

describe("assets search-many parity with single search", () => {
  it("matches single search across bundled, repeated-pack, and group-filtered queries", () => {
    const { project, home } = makeProject();
    const scenarios: Array<{ filters: string[]; limit: number; queries: string[] }> = [
      {
        filters: [],
        limit: 3,
        queries: ["load balancer", "database sql", "message queue", "order book", "zzqxwvutprm"],
      },
      {
        filters: ["--pack", "tech", "--pack", "core", "--pack", "tech"],
        limit: 4,
        queries: ["database", "robot agent", "load balancer"],
      },
      {
        filters: ["--pack", "tech", "--group", "backend-cloud-net"],
        limit: 3,
        queries: ["relational data", "database", "broker"],
      },
      {
        filters: ["--pack", "all"],
        limit: 2,
        queries: ["stopwatch", "human approval"],
      },
    ];

    for (const scenario of scenarios) {
      const groupedRun = invokeAssets(
        ["search-many", ...scenario.queries, ...scenario.filters, "--limit", String(scenario.limit), "--json"],
        { project, home },
      );
      expect(groupedRun.status, groupedRun.stderr).toBe(0);
      const grouped = JSON.parse(groupedRun.stdout) as GroupedAssetSearchResult[];
      expect(grouped).toHaveLength(scenario.queries.length);

      for (const [index, query] of scenario.queries.entries()) {
        const singleRun = invokeAssets(
          ["search", query, ...scenario.filters, "--limit", String(scenario.limit), "--json"],
          { project, home },
        );
        expect(singleRun.status, singleRun.stderr).toBe(0);
        const singleItems = JSON.parse(singleRun.stdout) as SingleSearchJsonItem[];
        expect(grouped[index]).toEqual({
          query,
          matches: projectSingleToGrouped(singleItems),
        });
      }
    }
  });

  it("preserves exact mixed bundled + custom pack ranking parity and single search output contract", () => {
    const { project, home } = makeProject([
      { name: "football", path: FOOTBALL_PACK_DIR },
      { name: "science", path: SCIENCE_PACK_DIR },
    ]);

    const filterSets = [
      [],
      ["--pack", "general", "--pack", "football"],
      ["--pack", "football", "--pack", "science"],
      ["--pack", "science", "--group", "physics-mechanics-em"],
    ];
    const queries = ["stopwatch", "bayes", "inductor", "load balancer", "referee whistle", "zzqxwvutprm"];

    for (const filters of filterSets) {
      const groupedRun = invokeAssets(
        ["search-many", ...queries, ...filters, "--limit", "3", "--json"],
        { project, home },
      );
      expect(groupedRun.status, groupedRun.stderr).toBe(0);
      const grouped = JSON.parse(groupedRun.stdout) as GroupedAssetSearchResult[];

      for (const [index, query] of queries.entries()) {
        const singleRun = invokeAssets(
          ["search", query, ...filters, "--limit", "3", "--json"],
          { project, home },
        );
        expect(singleRun.status, singleRun.stderr).toBe(0);
        const singleItems = JSON.parse(singleRun.stdout) as SingleSearchJsonItem[];
        expect(grouped[index]).toEqual({
          query,
          matches: projectSingleToGrouped(singleItems),
        });
      }
    }

    // Verify both stopwatch icons appear in mixed search and single search preserves { result, descriptor } with English fields.
    const singleStopwatch = invokeAssets(
      ["search", "stopwatch", "--pack", "general", "--pack", "football", "--json"],
      { project, home },
    );
    expect(singleStopwatch.status, singleStopwatch.stderr).toBe(0);
    const singlePayload = JSON.parse(singleStopwatch.stdout) as SingleSearchJsonItem[];
    expect(singlePayload.map((item) => `${item.result.pack}:${item.result.id}`)).toEqual([
      "general:stopwatch",
      "football:stopwatch",
    ]);
    for (const item of singlePayload) {
      expect(typeof item.descriptor.label).toBe("string");
      expect(typeof item.descriptor.description).toBe("string");
      expect(Array.isArray(item.descriptor.keywords)).toBe(true);
      expect(Array.isArray(item.descriptor.synonyms)).toBe(true);
      expect(Array.isArray(item.descriptor.negative_keywords)).toBe(true);
      expect("labels" in item.descriptor).toBe(false);
      expect("descriptions" in item.descriptor).toBe(false);
    }

    // Verify single search default limit remains 5.
    const singleDefaultLimit = invokeAssets(["search", "database", "--json"], { project, home });
    expect(singleDefaultLimit.status, singleDefaultLimit.stderr).toBe(0);
    expect(JSON.parse(singleDefaultLimit.stdout)).toHaveLength(5);
  });
});

describe("assets search-many instrumented single-load guarantees", () => {
  it("resolves settings once and loads each selected custom pack once across multiple queries", () => {
    const { project, home } = makeProject([
      { name: "football", path: FOOTBALL_PACK_DIR },
      { name: "science", path: SCIENCE_PACK_DIR },
    ]);

    const run = invokeAssets(
      [
        "search-many",
        "stopwatch",
        "bayes",
        "load balancer",
        "stopwatch",
        "zzqxwvutprm miss",
        "--limit",
        "3",
        "--json",
      ],
      { project, home },
    );
    expect(run.status, run.stderr).toBe(0);
    expect(JSON.parse(run.stdout)).toHaveLength(5);

    expect(settingsSpies.resolveSettingsSync).toHaveBeenCalledTimes(1);
    expect(customPackSpies.loadCustomPack).toHaveBeenCalledTimes(2);
    expect(customPackSpies.loadCustomPack.mock.calls.map((call) => call[1])).toEqual([
      "football",
      "science",
    ]);
    expect(catalogSpies.validateBundledCatalog.mock.calls.length).toBeLessThanOrEqual(1);
  });

  it("deduplicates repeated --pack flags and skips unselected custom packs", () => {
    const { project, home } = makeProject([
      { name: "football", path: FOOTBALL_PACK_DIR },
      { name: "science", path: SCIENCE_PACK_DIR },
    ]);

    const customOnly = invokeAssets(
      ["search-many", "stopwatch", "whistle", "crest", "--pack", "football", "--pack", "football", "--json"],
      { project, home },
    );
    expect(customOnly.status, customOnly.stderr).toBe(0);
    expect(settingsSpies.resolveSettingsSync).toHaveBeenCalledTimes(1);
    expect(customPackSpies.loadCustomPack).toHaveBeenCalledTimes(1);
    expect(customPackSpies.loadCustomPack).toHaveBeenCalledWith(FOOTBALL_PACK_DIR, "football");

    customPackSpies.loadCustomPack.mockClear();
    settingsSpies.resolveSettingsSync.mockClear();

    const bundledOnly = invokeAssets(
      ["search-many", "load balancer", "database sql", "message queue", "--pack", "tech", "--pack", "core", "--json"],
      { project, home },
    );
    expect(bundledOnly.status, bundledOnly.stderr).toBe(0);
    expect(settingsSpies.resolveSettingsSync).toHaveBeenCalledTimes(1);
    expect(customPackSpies.loadCustomPack).toHaveBeenCalledTimes(0);
  });
});

describe("assets CLI invalid requests, contradictory filters, and --lang removal", () => {
  it("fails nonzero with zero stdout before partial output on invalid search-many inputs", () => {
    const { project, home } = makeProject();
    const cases: Array<{ name: string; args: string[]; expectedError: RegExp }> = [
      {
        name: "no queries",
        args: ["search-many"],
        expectedError: /at least one non-empty query/,
      },
      {
        name: "empty query",
        args: ["search-many", ""],
        expectedError: /queries must be non-empty/,
      },
      {
        name: "whitespace query",
        args: ["search-many", "   \t\n  "],
        expectedError: /queries must be non-empty/,
      },
      {
        name: "one blank query among valid queries (text)",
        args: ["search-many", "load balancer", "", "database sql"],
        expectedError: /queries must be non-empty/,
      },
      {
        name: "one whitespace query among valid queries (json)",
        args: ["search-many", "load balancer", "   ", "database sql", "--json"],
        expectedError: /queries must be non-empty/,
      },
      {
        name: "unsupported pack",
        args: ["search-many", "load balancer", "--pack", "nonexistent"],
        expectedError: /Unknown pack 'nonexistent'/,
      },
      {
        name: "unsupported pack alongside valid pack",
        args: ["search-many", "load balancer", "--pack", "tech", "--pack", "nonexistent", "--json"],
        expectedError: /Unknown pack 'nonexistent'/,
      },
      {
        name: "mixing all with specific pack",
        args: ["search-many", "load balancer", "--pack", "all", "--pack", "tech"],
        expectedError: /--pack all cannot be combined/,
      },
      {
        name: "mixing specific pack with all",
        args: ["search-many", "load balancer", "--pack", "tech", "--pack", "all"],
        expectedError: /--pack all cannot be combined/,
      },
      {
        name: "conflicting --group values",
        args: ["search-many", "load balancer", "--group", "backend-cloud-net", "--group", "people-roles"],
        expectedError: /Conflicting --group/,
      },
      {
        name: "blank --group value",
        args: ["search-many", "load balancer", "--group", "   "],
        expectedError: /--group requires a non-empty group name/,
      },
      {
        name: "conflicting --limit values",
        args: ["search-many", "load balancer", "--limit", "2", "--limit", "4"],
        expectedError: /Conflicting --limit/,
      },
      {
        name: "conflicting --project values",
        args: ["search-many", "load balancer", "--project", "/tmp/project-a", "--project", "/tmp/project-b"],
        expectedError: /Conflicting --project/,
      },
      {
        name: "zero limit",
        args: ["search-many", "load balancer", "--limit", "0"],
        expectedError: /--limit must be a positive integer/,
      },
      {
        name: "negative limit",
        args: ["search-many", "load balancer", "--limit", "-2"],
        expectedError: /--limit must be a positive integer/,
      },
      {
        name: "fractional limit",
        args: ["search-many", "load balancer", "--limit", "1.5"],
        expectedError: /--limit must be a positive integer/,
      },
      {
        name: "decimal-zero limit",
        args: ["search-many", "load balancer", "--limit", "3.0"],
        expectedError: /--limit must be a positive integer/,
      },
      {
        name: "scientific notation limit",
        args: ["search-many", "load balancer", "--limit", "1e2"],
        expectedError: /--limit must be a positive integer/,
      },
      {
        name: "non-numeric limit",
        args: ["search-many", "load balancer", "--limit", "three"],
        expectedError: /--limit must be a positive integer/,
      },
      {
        name: "missing limit value",
        args: ["search-many", "load balancer", "--limit"],
        expectedError: /--limit requires a value/,
      },
      {
        name: "--offset disallowed for search-many",
        args: ["search-many", "load balancer", "--offset", "1"],
        expectedError: /--offset is not valid for search-many/,
      },
      {
        name: "--explain disallowed for search-many",
        args: ["search-many", "load balancer", "--explain"],
        expectedError: /--explain is not valid for search-many/,
      },
      {
        name: "unknown option",
        args: ["search-many", "load balancer", "--bogus"],
        expectedError: /Unknown option '--bogus'/,
      },
    ];

    for (const testCase of cases) {
      const run = invokeAssets(testCase.args, { project, home });
      expect(run.status, testCase.name).toBe(1);
      expect(run.stdout, `${testCase.name} stdout must be empty`).toBe("");
      expect(run.stderr, testCase.name).toMatch(testCase.expectedError);
    }
  });

  it("rejects --lang (including en, ru, and equals form) with an actionable English migration diagnostic", () => {
    const { project, home } = makeProject();
    const invocations = [
      ["search", "database", "--lang", "en"],
      ["search", "database", "--lang", "ru"],
      ["search", "database", "--lang", "de"],
      ["search", "database", "--lang=en"],
      ["search", "database", "--lang=ru"],
      ["search", "database", "--lang"],
      ["search-many", "load balancer", "--lang", "en"],
      ["search-many", "load balancer", "--lang", "ru"],
      ["list", "--lang", "en"],
    ];

    for (const args of invocations) {
      const run = invokeAssets(args, { project, home });
      expect(run.status, args.join(" ")).toBe(1);
      expect(run.stdout, `${args.join(" ")} stdout must be empty`).toBe("");
      expect(run.stderr, args.join(" ")).toMatch(/--lang has been removed/i);
      expect(run.stderr, args.join(" ")).toMatch(/English/i);
      expect(run.stderr, args.join(" ")).toMatch(/Remove --lang/i);
    }
  });

  it("fails before output when a selected custom pack path is missing", () => {
    const { project, home } = makeProject([
      { name: "broken", path: "./does-not-exist" },
    ]);

    const run = invokeAssets(
      ["search-many", "load balancer", "database sql", "--pack", "tech", "--pack", "broken", "--json"],
      { project, home },
    );
    expect(run.status).toBe(1);
    expect(run.stdout).toBe("");
    expect(run.stderr).toMatch(/does not exist/);
  });

  it("works end-to-end through the CLI entrypoint for valid and invalid invocations", () => {
    const { project, home } = makeProject([
      { name: "football", path: FOOTBALL_PACK_DIR },
    ]);

    const ok = runAssetsCliSubprocess(project, home, [
      "search-many",
      "load balancer",
      "stopwatch",
      "zzqxwvutprm",
      "--pack",
      "tech",
      "--pack",
      "general",
      "--pack",
      "football",
      "--limit",
      "2",
      "--json",
    ]);
    expect(ok.status, ok.stderr).toBe(0);
    const payload = JSON.parse(ok.stdout) as GroupedAssetSearchResult[];
    expect(payload).toHaveLength(3);
    expect(payload[0].matches[0]?.qualifiedId).toBe("tech:load-balancer");
    expect(payload[1].matches.map((m) => m.qualifiedId)).toEqual([
      "general:stopwatch",
      "football:stopwatch",
    ]);
    expect(payload[2].matches).toEqual([]);

    const badBlank = runAssetsCliSubprocess(project, home, [
      "search-many",
      "load balancer",
      "   ",
      "--json",
    ]);
    expect(badBlank.status).toBe(1);
    expect(badBlank.stdout).toBe("");
    expect(badBlank.stderr).toContain("search-many queries must be non-empty");

    const badLang = runAssetsCliSubprocess(project, home, [
      "search",
      "database",
      "--lang",
      "ru",
    ]);
    expect(badLang.status).toBe(1);
    expect(badLang.stdout).toBe("");
    expect(badLang.stderr).toContain("--lang has been removed");
  });
});
