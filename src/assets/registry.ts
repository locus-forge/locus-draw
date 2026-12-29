import type { AssetPorts } from "./ports.js";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, copyFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import type { Scene } from "../authoring/scene.js";
import type { ElementLike } from "../authoring/bounds.js";
import { packageRoot as findPackageRoot } from "../package/paths.js";
import { resolveSettings, resolveSettingsSync } from "../cli/settings.js";
import type { ResolvedAssetPack } from "../cli/settings.js";
import {
  BUNDLED_ASSET_PACKS,
  catalogSha256,
  codeUnitCompare,
  normalizeGroupSlug,
  parseAssetManifest,
  searchAssetCatalog,
  validateAssetManifestItems,
  validateBundledCatalog,
} from "./catalog.js";
import type {
  AssetCatalogEntry,
  AssetDescriptor,
  AssetManifestItem,
  AssetSearchOptions,
  AssetSearchResult,
  BundledAssetPack,
  ParsedAssetManifest,
} from "./catalog.js";
import {
  loadCustomPack,
  searchCustomPack,
} from "./customPack.js";
import type {
  CustomAssetDescriptor,
  CustomAssetManifestItem,
  CustomAssetSearchResult,
  CustomPackManifest,
  LoadedCustomPack,
  RankedCustomSearchHit,
} from "./customPack.js";
import {
  DEFAULT_IMAGE_EXTENSIONS,
  SUPPORTED_IMAGE_EXTENSIONS,
  SUPPORTED_IMAGE_MIME_TYPES,
  detectImageMimeType,
  fileIdPrefixForMimeType,
  mimeTypeFromFilename,
  tintSvgBytes,
} from "./imageMime.js";

export {
  ASSET_CATEGORIES,
  ASSET_DOMAINS,
  ASSET_VISUAL_KINDS,
  BUNDLED_ASSET_PACKS,
  catalogSha256,
  codeUnitCompare,
  normalizeAssetSearchText,
  parseAssetManifest,
  searchAssetCatalog,
  validateAssetManifestItems,
  validateBundledCatalog,
} from "./catalog.js";
export type {
  AssetCatalogEntry,
  AssetCategory,
  AssetDescriptor,
  AssetDomain,
  AssetLocalizedTerms,
  AssetLocalizedText,
  AssetManifestItem,
  AssetManifestV2,
  AssetManifestV3,
  AssetProvenance,
  AssetSearchMatch,
  AssetSearchOptions,
  AssetSearchReason,
  AssetSearchResult,
  AssetSvgReader,
  AssetVisualKind,
  BundledAssetPack,
  ParsedAssetManifest,
} from "./catalog.js";
export {
  DEFAULT_IMAGE_EXTENSIONS,
  SUPPORTED_IMAGE_EXTENSIONS,
  SUPPORTED_IMAGE_MIME_TYPES,
  detectImageMimeType,
  fileIdPrefixForMimeType,
  mimeTypeFromFilename,
  tintSvgBytes,
} from "./imageMime.js";
export type { ImageMimeType } from "./imageMime.js";
export {
  loadCustomPack,
  searchCustomPack,
} from "./customPack.js";
export type {
  CustomAssetDescriptor,
  CustomAssetManifestItem,
  CustomAssetSearchResult,
  CustomPackManifest,
  LoadedCustomPack,
  RankedCustomSearchHit,
} from "./customPack.js";

export const BUNDLED_PACKS = BUNDLED_ASSET_PACKS;
export type BundledPack = BundledAssetPack;

export interface AssetOptions {
  ports?: AssetPorts;
  group?: string;
  name?: string;
  code?: string;
  groupIndex?: number | null;
  group_index?: number | null;
  iconIndex?: number | null;
  icon_index?: number | null;
  aliases?: string[];
  mimeType?: string;
  mime_type?: string;
}

export class Asset {
  readonly ports?: AssetPorts;
  readonly id: string;
  readonly filename: string;
  readonly data: Buffer;
  readonly mimeType: string;
  readonly group: string;
  readonly name: string;
  readonly code: string;
  readonly groupIndex: number | null;
  readonly iconIndex: number | null;
  readonly aliases: string[];

  constructor(id: string, filename: string, data: Buffer | Uint8Array, options: AssetOptions = {}) {
    this.ports = options.ports;
    this.id = id;
    this.filename = filename;
    this.data = Buffer.from(data);
    this.mimeType = options.mimeType ?? options.mime_type ?? detectImageMimeType(this.data, filename);
    this.group = options.group ?? "";
    this.name = options.name ?? "";
    this.code = options.code ?? "";
    this.groupIndex = options.groupIndex ?? options.group_index ?? null;
    this.iconIndex = options.iconIndex ?? options.icon_index ?? null;
    this.aliases = options.aliases ?? [];
  }

  get mime_type(): string {
    return this.mimeType;
  }

  get group_index(): number | null {
    return this.groupIndex;
  }

  get icon_index(): number | null {
    return this.iconIndex;
  }
}

export interface AssetRegistryOptions {
  aliases?: Record<string, string>;
  order?: string[];
}

export interface PrefixRegistryOptions {
  includeUnprefixed?: boolean;
}

export type MergeRegistryEntry =
  | AssetRegistry
  | {
    registry: AssetRegistry;
    prefix?: string;
    includeUnprefixed?: boolean;
  };

export interface LoadPackOptions {
  pack?: string;
}

export interface LoadConfiguredAssetsOptions {
  start?: string;
  project?: string;
  home?: string;
  includeBundled?: boolean | readonly BundledPack[];
  packs?: readonly string[];
}

export class AssetRegistry {
  private readonly assets: Map<string, Asset>;
  private readonly aliases: Map<string, string>;
  private readonly order: string[];

  constructor(assets: Record<string, Asset> | Map<string, Asset> = {}, options: AssetRegistryOptions = {}) {
    this.assets = assets instanceof Map ? new Map(assets) : new Map(Object.entries(assets));
    this.aliases = new Map(Object.entries(options.aliases ?? {}));
    this.order = options.order ? [...options.order] : Array.from(this.assets.keys()).sort();
  }

  static bundled(pack: BundledPack = "core"): AssetRegistry {
    assertPack(pack);
    const root = join(packageDataRoot(), "assets", pack);
    const manifest = parseAssetManifest(
      JSON.parse(readFileSync(join(root, "manifest.json"), "utf8")),
      pack,
    );
    return AssetRegistry.fromItems(manifest.assets, join(root, "svg"));
  }

  static fromManifest(path: string, svgDir: string | null = null): AssetRegistry {
    const manifestPath = resolve(path);
    const root = svgDir ? resolve(svgDir) : join(dirname(manifestPath), "svg");
    const manifest = parseAssetManifest(
      JSON.parse(readFileSync(manifestPath, "utf8")),
    );
    return AssetRegistry.fromItems(manifest.assets, root);
  }

  static from_manifest(path: string, svgDir: string | null = null): AssetRegistry {
    return AssetRegistry.fromManifest(path, svgDir);
  }

  static fromDirectory(path: string, pattern?: string): AssetRegistry {
    const root = resolve(path);
    const registry = new AssetRegistry();
    const files = readdirSync(root, { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name)
      .sort(codeUnitCompare);

    if (pattern === undefined) {
      for (const filename of files) {
        const lower = filename.toLowerCase();
        const ext = DEFAULT_IMAGE_EXTENSIONS.find((candidate) => lower.endsWith(candidate));
        if (!ext) continue;
        const id = filename.slice(0, filename.length - ext.length);
        registry.register(id, join(root, filename));
      }
      return registry;
    }

    const suffix = pattern.startsWith("*.")
      ? pattern.slice(1)
      : pattern.startsWith(".")
        ? pattern
        : ".svg";
    const lowerSuffix = suffix.toLowerCase();
    for (const filename of files) {
      if (!filename.toLowerCase().endsWith(lowerSuffix)) continue;
      const id = filename.slice(0, filename.length - suffix.length);
      registry.register(id, join(root, filename));
    }
    return registry;
  }

  static from_directory(path: string, pattern?: string): AssetRegistry {
    return AssetRegistry.fromDirectory(path, pattern);
  }

  static loadPack(path: string, options: LoadPackOptions = {}): AssetRegistry {
    const loaded = loadCustomPack(path, options.pack);
    return registryFromLoadedCustomPack(loaded);
  }

  static load_pack(path: string, options: LoadPackOptions = {}): AssetRegistry {
    return AssetRegistry.loadPack(path, options);
  }

  static merge(...entries: MergeRegistryEntry[]): AssetRegistry {
    const assets = new Map<string, Asset>();
    const aliases = new Map<string, string>();
    const order: string[] = [];
    const seenOrder = new Set<string>();

    for (const entry of entries) {
      const normalized = entry instanceof AssetRegistry
        ? entry
        : entry.prefix
          ? entry.registry.withPrefix(entry.prefix, { includeUnprefixed: entry.includeUnprefixed })
          : entry.registry;

      for (const [key, asset] of normalized.assets.entries()) {
        assets.set(key, asset);
        // A later real asset key (unprefixed or qualified `<prefix>:<id>`) clears
        // any stale alias from earlier registries so it cannot shadow this asset.
        aliases.delete(key);
      }
      for (const id of normalized.order) {
        if (!normalized.assets.has(id)) continue;
        if (!seenOrder.has(id)) {
          seenOrder.add(id);
          order.push(id);
        }
      }
      for (const [alias, targetId] of normalized.aliases.entries()) {
        if (normalized.assets.has(alias) && targetId !== alias) {
          continue;
        }
        aliases.set(alias, targetId);
      }
    }

    return new AssetRegistry(assets, {
      aliases: Object.fromEntries(aliases),
      order,
    });
  }

  static async fromConfig(options: LoadConfiguredAssetsOptions = {}): Promise<AssetRegistry> {
    return loadConfiguredAssets(options);
  }

  static from_config(options: LoadConfiguredAssetsOptions = {}): Promise<AssetRegistry> {
    return loadConfiguredAssets(options);
  }

  static fromConfigSync(options: LoadConfiguredAssetsOptions = {}): AssetRegistry {
    return loadConfiguredAssetsSync(options);
  }

  static from_config_sync(options: LoadConfiguredAssetsOptions = {}): AssetRegistry {
    return loadConfiguredAssetsSync(options);
  }

  static fromItems(items: readonly AssetManifestItem[], root: string): AssetRegistry {
    validateAssetManifestItems(items, "registry manifest");
    const assets: Record<string, Asset> = {};
    const aliases: Record<string, string> = {};
    const order: string[] = [];

    for (const item of items) {
      const asset = new Asset(item.id, item.filename, readFileSync(join(root, item.filename)), {
        group: item.group ?? "",
        name: item.name ?? item.id,
        code: item.code ?? "",
        groupIndex: item.group_index ?? null,
        iconIndex: item.icon_index ?? null,
        aliases: item.aliases ?? [],
      });
      assets[asset.id] = asset;
      order.push(asset.id);
      for (const alias of assetAliases(asset)) {
        aliases[alias] ??= asset.id;
      }
    }

    return new AssetRegistry(assets, { aliases, order });
  }

  withPrefix(prefix: string, options: PrefixRegistryOptions = {}): AssetRegistry {
    const cleanPrefix = prefix.trim();
    if (!cleanPrefix) {
      throw new Error("AssetRegistry prefix must be a non-empty string.");
    }
    const includeUnprefixed = options.includeUnprefixed ?? true;
    const nextAssets = new Map<string, Asset>();
    const nextAliases = new Map<string, string>();
    const nextOrder: string[] = [];

    const orderSet = new Set(this.order);
    for (const id of this.order) {
      const asset = this.assets.get(id);
      if (!asset) continue;
      const prefixedKey = `${cleanPrefix}:${id}`;
      const targetId = includeUnprefixed ? id : prefixedKey;
      const storedAsset = includeUnprefixed
        ? asset
        : new Asset(targetId, asset.filename, asset.data, {
          group: asset.group,
          name: asset.name,
          code: asset.code,
          groupIndex: asset.groupIndex,
          iconIndex: asset.iconIndex,
          aliases: asset.aliases,
          mimeType: asset.mimeType,
          ports: asset.ports,
        });
      nextAssets.set(targetId, storedAsset);
      if (includeUnprefixed) {
        // Keep a dedicated prefixed slot so later packs with the same unprefixed id
        // cannot clobber explicit `<prefix>:<id>` lookups after AssetRegistry.merge().
        nextAssets.set(prefixedKey, storedAsset);
      }
      nextOrder.push(targetId);
    }

    // Preserve dedicated non-order lookup slots (e.g. `<pack>:<id>` from earlier merges)
    // alongside their newly prefixed counterparts (`<cleanPrefix>:<pack>:<id>`).
    for (const [key, asset] of this.assets.entries()) {
      if (orderSet.has(key)) continue;
      const prefixedKey = `${cleanPrefix}:${key}`;
      if (includeUnprefixed) {
        nextAssets.set(key, asset);
      }
      nextAssets.set(prefixedKey, asset);
    }

    for (const [alias, targetId] of this.aliases.entries()) {
      const prefixedTarget = `${cleanPrefix}:${targetId}`;
      if (includeUnprefixed) {
        const mapped = alias.startsWith(`${cleanPrefix}:`) ? prefixedTarget : targetId;
        if (!nextAssets.has(alias) || mapped === alias) {
          nextAliases.set(alias, mapped);
        }
      }
      const prefixedAlias = `${cleanPrefix}:${alias}`;
      if (!nextAssets.has(prefixedAlias) || prefixedTarget === prefixedAlias) {
        nextAliases.set(prefixedAlias, prefixedTarget);
      }
    }

    return new AssetRegistry(nextAssets, {
      aliases: Object.fromEntries(nextAliases),
      order: nextOrder,
    });
  }

  register(assetId: string, path: string): void {
    const filename = path.split(/[\\/]/).at(-1) ?? assetId;
    this.assets.set(assetId, new Asset(assetId, filename, readFileSync(path)));
    if (!this.order.includes(assetId)) {
      this.order.push(assetId);
    }
  }

  resolve(assetId: string): Asset {
    const resolvedId = this.aliases.get(assetId) ?? assetId;
    const asset = this.assets.get(resolvedId);
    if (!asset) {
      const suggestions = this.closestMatches(assetId, 3);
      const total = this.order.length;
      const hint = suggestions.length > 0 ? ` Closest matches: ${suggestions.join(", ")}.` : "";
      throw new Error(`Unknown asset id '${assetId}' (${total} assets in registry).${hint}`);
    }
    return asset;
  }

  private closestMatches(query: string, limit: number): string[] {
    if (this.assets.size === 0 || limit <= 0) {
      return [];
    }
    const normQuery = slug(query);
    const queryTokens = normQuery ? normQuery.split("_").filter(Boolean) : [];
    const bestByTarget = new Map<string, number>();

    const scoreCandidate = (candidate: string, targetId: string): void => {
      const normCandidate = slug(candidate);
      if (!normCandidate) {
        return;
      }
      let score: number;
      if (normQuery && normCandidate === normQuery) {
        score = 0;
      } else if (normQuery && (normCandidate.includes(normQuery) || normQuery.includes(normCandidate))) {
        score = 10 + Math.abs(normCandidate.length - normQuery.length);
      } else {
        const candidateTokens = normCandidate.split("_").filter(Boolean);
        let shared = 0;
        for (const qt of queryTokens) {
          if (candidateTokens.some((ct) => ct === qt || (qt.length >= 3 && (ct.startsWith(qt) || qt.startsWith(ct))))) {
            shared += 1;
          }
        }
        const dist = normQuery ? levenshteinBounded(normQuery, normCandidate, 16) : normCandidate.length;
        score = 100 - shared * 25 + dist;
      }
      const prev = bestByTarget.get(targetId);
      if (prev === undefined || score < prev) {
        bestByTarget.set(targetId, score);
      }
    };

    for (const id of this.order) {
      scoreCandidate(id, id);
    }
    for (const [alias, targetId] of this.aliases.entries()) {
      scoreCandidate(alias, targetId);
    }

    return [...bestByTarget.entries()]
      .sort((a, b) => a[1] - b[1] || codeUnitCompare(a[0], b[0]))
      .slice(0, limit)
      .map(([id]) => id);
  }

  resolveGroup(group: string, name: string): Asset {
    return this.resolve(`${slug(group)}:${slug(name)}`);
  }

  resolve_group(group: string, name: string): Asset {
    return this.resolveGroup(group, name);
  }

  resolveIndex(groupIndex: number, iconIndex: number): Asset {
    return this.resolve(`${String(groupIndex).padStart(2, "0")}-${String(iconIndex).padStart(2, "0")}`);
  }

  resolve_index(groupIndex: number, iconIndex: number): Asset {
    return this.resolveIndex(groupIndex, iconIndex);
  }

  idForGroup(group: string, name: string): string {
    return this.resolveGroup(group, name).id;
  }

  id_for_group(group: string, name: string): string {
    return this.idForGroup(group, name);
  }

  idForIndex(groupIndex: number, iconIndex: number): string {
    return this.resolveIndex(groupIndex, iconIndex).id;
  }

  id_for_index(groupIndex: number, iconIndex: number): string {
    return this.idForIndex(groupIndex, iconIndex);
  }

  ids(): string[] {
    return [...this.order];
  }

  list(): string[] {
    return this.ids();
  }

  groups(): Record<string, string[]> {
    const grouped: Record<string, string[]> = {};
    for (const assetId of this.order) {
      const asset = this.assets.get(assetId);
      if (!asset) {
        continue;
      }
      grouped[asset.group] ??= [];
      grouped[asset.group].push(asset.id);
    }
    return grouped;
  }

  items(): Asset[] {
    return this.order.map((assetId) => this.assets.get(assetId)).filter((asset): asset is Asset => Boolean(asset));
  }

  describe(assetId: string): Record<string, unknown> {
    return assetDict(this.resolve(assetId));
  }
}

function registryFromLoadedCustomPack(loaded: LoadedCustomPack): AssetRegistry {
  const assets: Record<string, Asset> = {};
  const aliases: Record<string, string> = {};
  const order: string[] = [];

  for (const item of loaded.assets) {
    const asset = new Asset(item.id, item.filename, item.data, {
      group: item.group,
      name: item.name,
      code: item.code,
      groupIndex: item.groupIndex,
      iconIndex: item.iconIndex,
      aliases: item.aliases,
      mimeType: item.mimeType,
      ports: item.ports,
    });
    assets[asset.id] = asset;
    order.push(asset.id);
    for (const alias of assetAliases(asset)) {
      aliases[alias] ??= asset.id;
    }
  }

  return new AssetRegistry(assets, { aliases, order });
}

export async function loadConfiguredAssets(
  options: LoadConfiguredAssetsOptions = {},
): Promise<AssetRegistry> {
  const settings = await resolveSettings({
    start: options.start,
    project: options.project,
    home: options.home,
  });
  return assembleConfiguredRegistry(settings.assetPacks ?? [], options);
}

export function loadConfiguredAssetsSync(
  options: LoadConfiguredAssetsOptions = {},
): AssetRegistry {
  const settings = resolveSettingsSync({
    start: options.start,
    project: options.project,
    home: options.home,
  });
  return assembleConfiguredRegistry(settings.assetPacks ?? [], options);
}

function assembleConfiguredRegistry(
  configuredPacks: readonly ResolvedAssetPack[],
  options: LoadConfiguredAssetsOptions,
): AssetRegistry {
  const configuredByName = new Map(configuredPacks.map((pack) => [pack.name, pack]));
  const entries: MergeRegistryEntry[] = [];

  if (options.packs !== undefined) {
    for (const packName of options.packs) {
      if (isBundledPack(packName)) {
        entries.push({ registry: AssetRegistry.bundled(packName), prefix: packName });
      } else {
        const custom = configuredByName.get(packName);
        if (!custom) {
          const available = [...BUNDLED_PACKS, ...configuredPacks.map((p) => p.name)].join(", ");
          throw new Error(`Unknown pack '${packName}'. Available: ${available}`);
        }
        entries.push({
          registry: AssetRegistry.loadPack(custom.dir, { pack: custom.name }),
          prefix: custom.name,
        });
      }
    }
    return AssetRegistry.merge(...entries);
  }

  const bundledToInclude: BundledPack[] = options.includeBundled === false
    ? []
    : options.includeBundled === true
      ? ["trading", "general", "tech", "core"]
      : Array.isArray(options.includeBundled)
        ? [...options.includeBundled]
        : ["core"];

  for (const pack of bundledToInclude) {
    entries.push({ registry: AssetRegistry.bundled(pack), prefix: pack });
  }

  // Merge lower-precedence custom packs first so higher-precedence packs win unprefixed ID collisions:
  // user library -> user explicit -> project library -> project explicit.
  const userLibraryPacks = configuredPacks.filter((pack) => pack.source === "user" && Boolean(pack.library));
  const userExplicitPacks = configuredPacks.filter((pack) => pack.source === "user" && !pack.library);
  const projectLibraryPacks = configuredPacks.filter((pack) => pack.source === "project" && Boolean(pack.library));
  const projectExplicitPacks = configuredPacks.filter((pack) => pack.source === "project" && !pack.library);
  for (const pack of [...userLibraryPacks, ...userExplicitPacks, ...projectLibraryPacks, ...projectExplicitPacks]) {
    entries.push({
      registry: AssetRegistry.loadPack(pack.dir, { pack: pack.name }),
      prefix: pack.name,
    });
  }

  return AssetRegistry.merge(...entries);
}

export function place(scene: Scene, iconId: string, x: number, y: number, size = 64, options: { registry?: AssetRegistry | null; tint?: string } = {}): ElementLike {
  return scene.placeAsset(iconId, x, y, size, options);
}

export function placeRect(
  scene: Scene,
  iconId: string,
  x: number,
  y: number,
  w: number,
  h: number,
  options: { registry?: AssetRegistry | null; tint?: string } = {},
): ElementLike {
  return scene.placeAssetRect(iconId, x, y, w, h, options);
}

export const place_rect = placeRect;

export function bundledManifest(pack: BundledPack = "core"): AssetManifestItem[] {
  assertPack(pack);
  const manifest = readBundledManifest(pack);
  return manifest.assets.map(legacyManifestItem);
}

export function searchAssets(
  query: string,
  options: AssetSearchOptions = {},
): AssetSearchResult[] {
  const catalog = bundledCatalog();
  return searchAssetCatalog(query, catalog.entries, catalog.digest, options);
}

export function getAssetDescriptor(
  pack: BundledPack,
  id: string,
): AssetDescriptor {
  assertPack(pack);
  return structuredClone(lookupBundledDescriptor(bundledCatalog(), pack, id));
}

export function exportBundledAssets(target: string, pack: BundledPack = "core"): string {
  assertPack(pack);
  const destination = resolve(target);
  const root = join(packageDataRoot(), "assets", pack);
  mkdirSync(destination, { recursive: true });

  for (const filename of ["manifest.json", "manifest.csv"]) {
    copyFileSync(join(root, filename), join(destination, filename));
  }
  copyFileSync(
    join(packageDataRoot(), "assets", "PROVENANCE.md"),
    join(destination, "PROVENANCE.md"),
  );

  const svgDestination = join(destination, "svg");
  if (existsSync(svgDestination)) {
    rmSync(svgDestination, { recursive: true, force: true });
  }
  mkdirSync(svgDestination, { recursive: true });
  for (const filename of readdirSync(join(root, "svg"))) {
    if (filename.endsWith(".svg")) {
      copyFileSync(join(root, "svg", filename), join(svgDestination, filename));
    }
  }
  return destination;
}

export const bundled_manifest = bundledManifest;
export const export_bundled_assets = exportBundledAssets;

interface LoadedBundledCatalog {
  entries: AssetCatalogEntry[];
  byPack: Record<BundledPack, Map<string, AssetDescriptor>>;
  digest: string;
}

let loadedBundledCatalog: LoadedBundledCatalog | null = null;

function readBundledManifest(pack: BundledPack): ParsedAssetManifest {
  return parseAssetManifest(
    JSON.parse(
      readFileSync(
        join(packageDataRoot(), "assets", pack, "manifest.json"),
        "utf8",
      ),
    ),
    pack,
  );
}

function bundledCatalog(): LoadedBundledCatalog {
  if (loadedBundledCatalog) {
    return loadedBundledCatalog;
  }
  const manifests = Object.fromEntries(
    BUNDLED_ASSET_PACKS.map((pack) => [pack, readBundledManifest(pack)]),
  ) as Record<BundledAssetPack, ParsedAssetManifest>;
  const descriptors = validateBundledCatalog(manifests);
  const byPack = Object.fromEntries(
    BUNDLED_PACKS.map((pack) => [pack, new Map<string, AssetDescriptor>()]),
  ) as Record<BundledPack, Map<string, AssetDescriptor>>;
  const entries: AssetCatalogEntry[] = [];
  let offset = 0;
  for (const pack of BUNDLED_PACKS) {
    const count = manifests[pack].assets.length;
    for (const descriptor of descriptors.slice(offset, offset + count)) {
      byPack[pack].set(descriptor.id, descriptor);
      entries.push({ pack, descriptor });
    }
    offset += count;
  }
  loadedBundledCatalog = {
    entries,
    byPack,
    digest: catalogSha256(descriptors),
  };
  return loadedBundledCatalog;
}

function legacyManifestItem(item: AssetManifestItem): AssetManifestItem {
  return {
    id: item.id,
    group: item.group,
    name: item.name,
    code: item.code,
    group_index: item.group_index,
    icon_index: item.icon_index,
    filename: item.filename,
    viewBox: item.viewBox,
    aliases: item.aliases ? [...item.aliases] : [],
    colors: item.colors ? [...item.colors] : [],
  };
}

const BUNDLED_PACK_PURPOSE: Readonly<Record<BundledPack, string>> = {
  core: "AI agents, data pipelines, and 24px architecture outlines",
  trading: "Markets, order books, positions, derivatives, and risk",
  general: "People, study, process flows, decisions, time, and status",
  tech: "Hardware, OS, data structures, algorithms, cloud, and devtools",
};

const DEFAULT_LIST_LIMIT = 16;
const DEFAULT_SEARCH_LIMIT = 5;
const DEFAULT_SEARCH_MANY_LIMIT = 3;
const REMOVED_LANG_ERROR =
  "--lang has been removed because icon discovery and output are now English-only. Remove --lang and query with short English concepts.";

export interface GroupedAssetSearchMatch {
  pack: string;
  id: string;
  qualifiedId: string;
  group: string;
  label: string;
  description: string;
}

export interface GroupedAssetSearchResult {
  query: string;
  matches: GroupedAssetSearchMatch[];
}

export interface AssetsCliContext {
  start?: string;
  project?: string;
  home?: string;
  stdout?: (text: string) => void;
  stderr?: (text: string) => void;
}

export function assetsMain(argv = process.argv.slice(2), context: AssetsCliContext = {}): number {
  const emitStdout = context.stdout ?? ((text: string) => {
    writeFileSync(1, text);
  });
  const emitStderr = context.stderr ?? ((text: string) => {
    console.error(text);
  });
  const printLine = (value: string): void => {
    emitStdout(`${value}\n`);
  };

  try {
    const preArgs = parseAssetsArgs(argv);
    if (preArgs.help || !preArgs.command) {
      printAssetsUsage(emitStdout);
      return preArgs.command ? 0 : 2;
    }

    const settings = resolveSettingsSync({
      start: context.start,
      project: preArgs.project ?? context.project,
      home: context.home,
    });
    const configuredPacks = settings.assetPacks ?? [];
    const configuredByName = new Map(configuredPacks.map((pack) => [pack.name, pack]));
    const allPacks = [...BUNDLED_PACKS, ...configuredPacks.map((pack) => pack.name)];

    if (preArgs.command === "packs") {
      if (preArgs.json) {
        printLine(JSON.stringify(allPacks));
      } else {
        const lines: string[] = [];
        for (const pack of BUNDLED_PACKS) {
          const count = bundledCatalog().byPack[pack].size;
          lines.push(`${pack}\t${count}\tbundled\t${BUNDLED_PACK_PURPOSE[pack]}`);
        }
        for (const pack of configuredPacks) {
          try {
            const loaded = loadCustomPack(pack.dir, pack.name);
            lines.push(`${pack.name}\t${loaded.assets.length}\t${pack.source}\t${loaded.description ?? "Custom asset pack"}`);
          } catch {
            lines.push(`${pack.name}\t0\t${pack.source}\tCustom asset pack (unreadable path)`);
          }
        }
        printLine(lines.join("\n"));
      }
      return 0;
    }

    if (preArgs.command === "search") {
      const searchContext = prepareAssetSearchContext(preArgs.rawPacks, configuredByName, allPacks);
      const limit = preArgs.limit ?? DEFAULT_SEARCH_LIMIT;
      const projected = executePreparedSearch(
        searchContext,
        preArgs.query ?? "",
        preArgs.group ?? undefined,
        limit,
      );
      if (preArgs.json) {
        printLine(JSON.stringify(projected, null, 2));
      } else if (projected.length === 0) {
        printLine("No matching assets.");
      } else {
        printLine(formatSearchResults(projected, preArgs.explain));
      }
      return 0;
    }

    if (preArgs.command === "search-many") {
      const searchContext = prepareAssetSearchContext(preArgs.rawPacks, configuredByName, allPacks);
      const limit = preArgs.limit ?? DEFAULT_SEARCH_MANY_LIMIT;
      const groups: GroupedAssetSearchResult[] = preArgs.queries.map((query) => {
        const hits = executePreparedSearch(
          searchContext,
          query,
          preArgs.group ?? undefined,
          limit,
        );
        return {
          query,
          matches: hits.map(({ result, descriptor }) => projectGroupedSearchMatch(result, descriptor)),
        };
      });
      if (preArgs.json) {
        printLine(JSON.stringify(groups));
      } else {
        printLine(formatGroupedSearchResults(groups));
      }
      return 0;
    }

    const selectedPackName = preArgs.rawPacks.length === 0 ? "core" : preArgs.rawPacks[0];
    let registry: AssetRegistry;
    let labelsById = new Map<string, string>();
    if (isBundledPack(selectedPackName)) {
      registry = AssetRegistry.bundled(selectedPackName);
      for (const [id, descriptor] of bundledCatalog().byPack[selectedPackName].entries()) {
        labelsById.set(id, descriptor.label);
      }
    } else {
      const configured = configuredByName.get(selectedPackName);
      if (!configured) {
        throw new Error(`Unknown pack '${selectedPackName}'. Available: ${allPacks.join(", ")}`);
      }
      const loaded = loadCustomPack(configured.dir, configured.name);
      registry = registryFromLoadedCustomPack(loaded);
      for (const item of loaded.assets) {
        labelsById.set(item.id, item.descriptor.label);
      }
    }

    if (preArgs.command === "groups") {
      const groups = registry.groups();
      if (preArgs.json) {
        printLine(JSON.stringify(groups));
      } else {
        printLine(Object.entries(groups).map(([group, ids]) => `${group}: ${ids.length}`).join("\n"));
      }
      return 0;
    }

    if (preArgs.command === "list") {
      let assets = registry.items();
      if (preArgs.group) {
        const group = slug(preArgs.group);
        assets = assets.filter((asset) => slug(asset.group) === group);
      }
      const total = assets.length;
      const offset = preArgs.offset ?? 0;
      if (preArgs.json) {
        const page = preArgs.limit !== undefined || preArgs.offset !== undefined
          ? assets.slice(offset, preArgs.limit !== undefined ? offset + preArgs.limit : undefined)
          : assets;
        printLine(JSON.stringify(page.map(assetDict), null, 2));
        return 0;
      }
      const limit = preArgs.limit ?? DEFAULT_LIST_LIMIT;
      const page = assets.slice(offset, offset + limit);
      if (page.length === 0) {
        printLine(total === 0 ? "No matching assets." : `No assets at offset ${offset} (${total} total).`);
        return 0;
      }
      const lines = page.map((asset) => {
        const label = labelsById.get(asset.id) || asset.name || asset.id;
        return `${selectedPackName}:${asset.id}  ${label}`;
      });
      if (page.length < total || preArgs.limit !== undefined || preArgs.offset !== undefined) {
        const start = offset + 1;
        const end = offset + page.length;
        const nextHint = end < total ? `; next: --offset ${end}` : "";
        lines.push(`Showing ${start}-${end} of ${total}${nextHint}`);
      }
      printLine(lines.join("\n"));
      return 0;
    }

    if (preArgs.command === "show") {
      if (!preArgs.assetId) {
        throw new Error("show requires an asset id");
      }
      printLine(JSON.stringify(registry.describe(preArgs.assetId), null, 2));
      return 0;
    }

    if (preArgs.command === "export") {
      if (!preArgs.target) {
        throw new Error("export requires a target directory");
      }
      if (!isBundledPack(selectedPackName)) {
        const configured = configuredByName.get(selectedPackName);
        throw new Error(
          `export is only supported for bundled packs (${BUNDLED_PACKS.join(", ")}). Custom pack '${selectedPackName}' already lives at '${configured?.dir ?? ""}'.`,
        );
      }
      printLine(exportBundledAssets(preArgs.target, selectedPackName));
      return 0;
    }

    printAssetsUsage(emitStdout);
    return 2;
  } catch (error) {
    emitStderr(error instanceof Error ? error.message : String(error));
    return 1;
  }
}

interface PreparedAssetSearchContext {
  bundledPacksArg: readonly BundledPack[] | "all" | null;
  bundledCatalog: LoadedBundledCatalog | null;
  loadedCustomPacks: LoadedCustomPack[];
}

interface SearchHitProjection {
  result: AssetSearchResult | CustomAssetSearchResult;
  descriptor: AssetDescriptor | CustomAssetDescriptor;
}

function prepareAssetSearchContext(
  rawPacks: readonly string[],
  configuredByName: ReadonlyMap<string, ResolvedAssetPack>,
  allPacks: readonly string[],
): PreparedAssetSearchContext {
  const selectedPacks = resolveSearchPackNames(rawPacks, allPacks);
  const selectedBundled = selectedPacks.filter(isBundledPack);
  const selectedCustom = selectedPacks
    .map((name) => configuredByName.get(name))
    .filter((pack): pack is ResolvedAssetPack => Boolean(pack));

  const bundledPacksArg: readonly BundledPack[] | "all" | null = selectedBundled.length === 0
    ? null
    : selectedBundled.length === BUNDLED_PACKS.length
      ? "all"
      : selectedBundled;
  const resolvedBundledCatalog = bundledPacksArg !== null ? bundledCatalog() : null;
  const loadedCustomPacks = selectedCustom.map((pack) => loadCustomPack(pack.dir, pack.name));

  return {
    bundledPacksArg,
    bundledCatalog: resolvedBundledCatalog,
    loadedCustomPacks,
  };
}

function lookupBundledDescriptor(
  catalog: LoadedBundledCatalog,
  pack: BundledPack,
  id: string,
): AssetDescriptor {
  const descriptor = catalog.byPack[pack].get(id);
  if (!descriptor) {
    throw new Error(`Unknown asset descriptor '${pack}:${id}'.`);
  }
  return descriptor;
}

function executePreparedSearch(
  searchContext: PreparedAssetSearchContext,
  query: string,
  group: string | undefined,
  limit: number,
): SearchHitProjection[] {
  // Fast path when only bundled packs are searched: preserve exact bundled behavior.
  if (searchContext.loadedCustomPacks.length === 0) {
    if (!searchContext.bundledCatalog || !searchContext.bundledPacksArg) {
      return [];
    }
    const results = searchAssetCatalog(
      query,
      searchContext.bundledCatalog.entries,
      searchContext.bundledCatalog.digest,
      {
        packs: searchContext.bundledPacksArg,
        group,
        limit,
      },
    );
    return results.map((result) => ({
      result,
      descriptor: lookupBundledDescriptor(
        searchContext.bundledCatalog!,
        result.pack,
        result.id,
      ),
    }));
  }

  const mergedHits: Array<{
    result: AssetSearchResult | CustomAssetSearchResult;
    descriptor: AssetDescriptor | CustomAssetDescriptor;
    exactClass: number;
    matchedTokenCount: number;
  }> = [];

  if (searchContext.bundledCatalog && searchContext.bundledPacksArg) {
    const bundledResults = searchAssetCatalog(
      query,
      searchContext.bundledCatalog.entries,
      searchContext.bundledCatalog.digest,
      {
        packs: searchContext.bundledPacksArg,
        group,
        limit: Math.max(limit * 4, 100),
      },
    );
    for (const result of bundledResults) {
      const hasExactId = result.reasons.some((r) => r.field === "id" && r.match === "exact");
      const hasExactAlias = result.reasons.some((r) => r.field === "alias" && r.match === "exact" && r.delta >= 10_000);
      const hasExactToken = result.reasons.some((r) => r.match === "exact");
      const exactClass = hasExactId ? 3 : hasExactAlias ? 2 : hasExactToken ? 1 : 0;
      const matchedTokenCount = new Set(
        result.reasons
          .filter((r) => r.match !== "negative" && r.match !== "phrase" && r.delta < 10_000)
          .map((r) => r.query_term),
      ).size;
      mergedHits.push({
        result,
        descriptor: lookupBundledDescriptor(
          searchContext.bundledCatalog,
          result.pack,
          result.id,
        ),
        exactClass,
        matchedTokenCount,
      });
    }
  }

  for (const loaded of searchContext.loadedCustomPacks) {
    const hits: RankedCustomSearchHit[] = searchCustomPack(query, loaded, { group });
    for (const hit of hits) {
      mergedHits.push(hit);
    }
  }

  mergedHits.sort((left, right) => (
    right.result.score - left.result.score
    || right.exactClass - left.exactClass
    || right.matchedTokenCount - left.matchedTokenCount
    || codeUnitCompare(left.result.id, right.result.id)
  ));

  return mergedHits.slice(0, limit).map(({ result, descriptor }) => ({
    result,
    descriptor,
  }));
}

interface ParsedAssetsArgs {
  rawPacks: string[];
  project: string | undefined;
  json: boolean;
  group: string | null;
  command: string | null;
  assetId: string | null;
  target: string | null;
  query: string | null;
  queries: string[];
  limit: number | undefined;
  offset: number | undefined;
  explain: boolean;
  help: boolean;
}

function parseAssetsArgs(argv: string[]): ParsedAssetsArgs {
  let json = false;
  let group: string | null = null;
  let project: string | undefined;
  let help = false;
  let limit: number | undefined;
  let offset: number | undefined;
  let explain = false;
  const packValues: string[] = [];
  const positional: string[] = [];

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--pack") {
      packValues.push(requiredOptionValue(argv, ++index, "--pack"));
    } else if (arg === "--project") {
      const nextProject = requiredOptionValue(argv, ++index, "--project");
      if (project !== undefined && resolve(project) !== resolve(nextProject)) {
        throw new Error(`Conflicting --project values '${project}' and '${nextProject}'`);
      }
      project = nextProject;
    } else if (arg === "--json") {
      json = true;
    } else if (arg === "--group") {
      const nextGroup = requiredOptionValue(argv, ++index, "--group");
      const normalizedNextGroup = normalizeGroupSlug(nextGroup);
      if (!normalizedNextGroup) {
        throw new Error("--group requires a non-empty group name");
      }
      if (group !== null && normalizeGroupSlug(group) !== normalizedNextGroup) {
        throw new Error(`Conflicting --group values '${group}' and '${nextGroup}'`);
      }
      group = nextGroup;
    } else if (arg === "--limit") {
      const raw = requiredNumberOptionValue(argv, ++index, "--limit");
      const nextLimit = parsePositiveIntegerOption(raw, "--limit");
      if (limit !== undefined && limit !== nextLimit) {
        throw new Error(`Conflicting --limit values '${limit}' and '${nextLimit}'`);
      }
      limit = nextLimit;
    } else if (arg === "--offset") {
      const raw = requiredNumberOptionValue(argv, ++index, "--offset");
      const nextOffset = parseNonNegativeIntegerOption(raw, "--offset");
      if (offset !== undefined && offset !== nextOffset) {
        throw new Error(`Conflicting --offset values '${offset}' and '${nextOffset}'`);
      }
      offset = nextOffset;
    } else if (arg === "--lang" || arg.startsWith("--lang=")) {
      throw new Error(REMOVED_LANG_ERROR);
    } else if (arg === "--explain") {
      explain = true;
    } else if (arg === "--help" || arg === "-h") {
      help = true;
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option '${arg}'`);
    } else {
      positional.push(arg);
    }
  }

  const command = positional[0] ?? null;
  if (command === "search") {
    if (offset !== undefined) {
      throw new Error("--offset is not valid for search");
    }
    return {
      rawPacks: packValues,
      project,
      json,
      group,
      command,
      assetId: null,
      target: null,
      query: positional.slice(1).join(" "),
      queries: [],
      limit,
      offset: undefined,
      explain,
      help,
    };
  }
  if (command === "search-many") {
    if (offset !== undefined) {
      throw new Error("--offset is not valid for search-many");
    }
    if (explain) {
      throw new Error("--explain is not valid for search-many");
    }
    const queries = positional.slice(1);
    if (!help) {
      if (queries.length === 0) {
        throw new Error("search-many requires at least one non-empty query");
      }
      if (queries.some((query) => query.trim().length === 0)) {
        throw new Error("search-many queries must be non-empty");
      }
    }
    return {
      rawPacks: packValues,
      project,
      json,
      group,
      command,
      assetId: null,
      target: null,
      query: null,
      queries,
      limit,
      offset: undefined,
      explain: false,
      help,
    };
  }
  if (command === "list") {
    if (explain) {
      throw new Error("--explain is valid only for search");
    }
    if (packValues.length > 1) {
      throw new Error("Existing asset commands accept exactly one --pack");
    }
    return {
      rawPacks: packValues,
      project,
      json,
      group,
      command,
      assetId: null,
      target: null,
      query: null,
      queries: [],
      limit,
      offset,
      explain: false,
      help,
    };
  }
  if (limit !== undefined || offset !== undefined || explain) {
    throw new Error("--limit, --offset, and --explain are not valid for this command");
  }
  if (packValues.length > 1) {
    throw new Error("Existing asset commands accept exactly one --pack");
  }
  return {
    rawPacks: packValues,
    project,
    json,
    group,
    command,
    assetId: command === "show" ? positional[1] ?? null : null,
    target: command === "export" ? positional[1] ?? null : null,
    query: null,
    queries: [],
    limit: undefined,
    offset: undefined,
    explain: false,
    help,
  };
}

function parsePositiveIntegerOption(raw: string, option: string): number {
  if (!/^[1-9]\d*$/.test(raw)) {
    throw new Error(`${option} must be a positive integer`);
  }
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new Error(`${option} must be a positive integer`);
  }
  return parsed;
}

function parseNonNegativeIntegerOption(raw: string, option: string): number {
  if (!/^(?:0|[1-9]\d*)$/.test(raw)) {
    throw new Error(`${option} must be a non-negative integer`);
  }
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new Error(`${option} must be a non-negative integer`);
  }
  return parsed;
}

function requiredOptionValue(
  argv: readonly string[],
  index: number,
  option: string,
): string {
  const value = argv[index];
  if (!value || value.startsWith("-")) {
    throw new Error(`${option} requires a value`);
  }
  return value;
}

function requiredNumberOptionValue(
  argv: readonly string[],
  index: number,
  option: string,
): string {
  const value = argv[index];
  if (!value || (value.startsWith("-") && !/^-\d/.test(value))) {
    throw new Error(`${option} requires a value`);
  }
  return value;
}

function resolveSearchPackNames(values: readonly string[], allPacks: readonly string[]): string[] {
  if (values.length === 0) {
    return [...allPacks];
  }
  if (values.includes("all")) {
    if (values.length !== 1) {
      throw new Error("--pack all cannot be combined with another pack");
    }
    return [...allPacks];
  }
  const available = new Set(allPacks);
  const requested = new Set<string>();
  for (const value of values) {
    if (!available.has(value)) {
      throw new Error(`Unknown pack '${value}'. Available: ${allPacks.join(", ")}`);
    }
    requested.add(value);
  }
  return allPacks.filter((pack) => requested.has(pack));
}

function isBundledPack(value: string): value is BundledPack {
  return BUNDLED_PACKS.includes(value as BundledPack);
}

function assertPack(pack: string): asserts pack is BundledPack {
  if (!BUNDLED_PACKS.includes(pack as BundledPack)) {
    throw new Error(`Unknown pack '${pack}'. Available: ${BUNDLED_PACKS.join(", ")}`);
  }
}

function packageDataRoot(): string {
  return findPackageRoot(import.meta.url);
}

function assetAliases(asset: Asset): Set<string> {
  const aliases = new Set(asset.aliases.filter(Boolean));
  if (asset.name) {
    aliases.add(asset.name);
  }
  if (asset.code) {
    aliases.add(asset.code);
  }
  if (asset.group && asset.name) {
    aliases.add(`${asset.group}:${asset.name}`);
    const normGroup = slug(asset.group);
    const normName = slug(asset.name);
    if (normGroup && normName) {
      aliases.add(`${normGroup}:${normName}`);
    }
  }
  return aliases;
}

function slug(value: string): string {
  return normalizeGroupSlug(value);
}

function levenshteinBounded(left: string, right: string, maxDistance: number): number {
  if (Math.abs(left.length - right.length) > maxDistance) {
    return maxDistance + 1;
  }
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i += 1) {
    const current = [i];
    let rowMin = i;
    for (let j = 1; j <= right.length; j += 1) {
      const cost = left.charCodeAt(i - 1) === right.charCodeAt(j - 1) ? 0 : 1;
      const value = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + cost);
      current[j] = value;
      if (value < rowMin) {
        rowMin = value;
      }
    }
    if (rowMin > maxDistance) {
      return maxDistance + 1;
    }
    previous = current;
  }
  return previous[right.length];
}

function assetDict(asset: Asset): Record<string, unknown> {
  return {
    id: asset.id,
    filename: asset.filename,
    mimeType: asset.mimeType,
    group: asset.group,
    name: asset.name,
    code: asset.code,
    group_index: asset.groupIndex,
    icon_index: asset.iconIndex,
    aliases: asset.aliases,
  };
}

function descriptorLabel(
  descriptor: AssetDescriptor | CustomAssetDescriptor,
  fallbackId: string,
): string {
  return (descriptor.label ?? "").trim() || (descriptor.name ?? "").trim() || fallbackId;
}

function descriptorDescription(
  descriptor: AssetDescriptor | CustomAssetDescriptor,
): string {
  const full = (descriptor.description ?? "").trim().replace(/\s+/gu, " ");
  const characters = Array.from(full);
  return characters.length <= 180 ? full : characters.slice(0, 179).join("") + "…";
}

function projectGroupedSearchMatch(
  result: AssetSearchResult | CustomAssetSearchResult,
  descriptor: AssetDescriptor | CustomAssetDescriptor,
): GroupedAssetSearchMatch {
  return {
    pack: result.pack,
    id: result.id,
    qualifiedId: `${result.pack}:${result.id}`,
    group: descriptor.group || "",
    label: descriptorLabel(descriptor, result.id),
    description: descriptorDescription(descriptor),
  };
}

function formatSearchResults(
  items: ReadonlyArray<SearchHitProjection>,
  explain: boolean,
): string {
  return items.flatMap(({ result, descriptor }, index) => {
    const scoreTag = explain ? ` (score ${result.score})` : "";
    const label = descriptorLabel(descriptor, result.id);
    const description = descriptorDescription(descriptor);
    const descSuffix = description ? `: ${description}` : "";
    const lines = [
      `${index + 1}. ${result.pack}:${result.id} [${descriptor.group || ""}] — ${label}${descSuffix}${scoreTag}`,
    ];
    if (explain) {
      for (const item of result.reasons) {
        const delta = item.delta >= 0 ? `+${item.delta}` : String(item.delta);
        lines.push(
          `   ${delta} ${item.match} ${item.field}: ${item.query_term} -> ${item.matched_term}`,
        );
      }
    }
    return lines;
  }).join("\n");
}

function formatGroupedSearchResults(
  groups: readonly GroupedAssetSearchResult[],
): string {
  return groups.map(({ query, matches }) => {
    const lines = [`Query: ${query}`];
    if (matches.length === 0) {
      lines.push("No matching assets.");
    } else {
      matches.forEach((match, index) => {
        const descSuffix = match.description ? `: ${match.description}` : "";
        lines.push(
          `${index + 1}. ${match.qualifiedId} [${match.group}] — ${match.label}${descSuffix}`,
        );
      });
    }
    return lines.join("\n");
  }).join("\n\n");
}

function printAssetsUsage(emitStdout: (text: string) => void): void {
  const text = `Usage: locus-draw assets [--pack PACK|all] [--project DIR] <command> [options]

Commands:
  packs [--json]
  groups [--json]
  list [--group GROUP] [--limit N] [--offset M] [--json]
  show ASSET_ID
  search QUERY... [--pack PACK|all] [--group GROUP] [--limit N] [--explain] [--json]
  search-many QUERY... [--pack PACK|all] [--group GROUP] [--limit N] [--json]
  export TARGET

Search in English. Quote each search-many concept separately (default: 3 matches each).
Use show with --pack PACK and a bare ID to inspect the file before placement.
`;
  emitStdout(text);
}
