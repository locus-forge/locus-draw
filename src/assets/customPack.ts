import { checkAssetPorts, type AssetPorts } from "./ports.js";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import {
  codeUnitCompare,
  normalizeAssetSearchText,
  normalizeGroupSlug,
  parseAssetManifest,
  validateAssetManifestItems,
} from "./catalog.js";
import type {
  AssetDescriptor,
  AssetLocalizedTerms,
  AssetLocalizedText,
  AssetManifestItem,
  AssetSearchMatch,
  AssetSearchReason,
} from "./catalog.js";
import {
  SUPPORTED_IMAGE_EXTENSIONS,
  detectImageMimeType,
  mimeTypeFromFilename,
} from "./imageMime.js";

export interface CustomAssetManifestItem {
  ports?: AssetPorts;
  id: string;
  filename: string;
  name?: string;
  group?: string;
  code?: string;
  group_index?: number;
  icon_index?: number;
  viewBox?: string;
  colors?: string[];
  aliases?: string[];
  label?: string;
  labels?: Partial<AssetLocalizedText>;
  description?: string;
  descriptions?: Partial<AssetLocalizedText>;
  keywords?: string[] | Partial<AssetLocalizedTerms>;
  synonyms?: string[] | Partial<AssetLocalizedTerms>;
  negative_keywords?: string[] | Partial<AssetLocalizedTerms>;
  tags?: string[];
}

export interface CustomPackManifest {
  schema_version?: number;
  pack?: string;
  name?: string;
  description?: string;
  assets: CustomAssetManifestItem[];
}

export interface CustomAssetDescriptor {
  id: string;
  pack: string;
  name: string;
  filename: string;
  mimeType: string;
  group: string;
  aliases: string[];
  label: string;
  description: string;
  keywords: string[];
  synonyms: string[];
  negative_keywords: string[];
  custom: true;
}

export interface LoadedCustomPackAsset {
  ports?: AssetPorts;
  id: string;
  filename: string;
  data: Buffer;
  mimeType: string;
  group: string;
  name: string;
  code: string;
  groupIndex: number | null;
  iconIndex: number | null;
  aliases: string[];
  descriptor: CustomAssetDescriptor;
}

export interface LoadedCustomPack {
  pack: string;
  dir: string;
  description?: string;
  assets: LoadedCustomPackAsset[];
  digest: string;
}

export interface CustomAssetSearchResult {
  id: string;
  pack: string;
  score: number;
  reasons: AssetSearchReason[];
  catalog_sha256: string;
}

export interface RankedCustomSearchHit {
  result: CustomAssetSearchResult;
  descriptor: CustomAssetDescriptor;
  exactClass: number;
  matchedTokenCount: number;
}

const MATCH_WEIGHTS = {
  label: { exact: 80, prefix: 40, edit1: 20 },
  name: { exact: 80, prefix: 40, edit1: 20 },
  alias: { exact: 80, prefix: 40, edit1: 20 },
  synonym: { exact: 70, prefix: 35, edit1: 18 },
  keyword: { exact: 50, prefix: 25, edit1: 12 },
  description: { exact: 15, prefix: 8, edit1: 4 },
  group: { exact: 10, prefix: 5, edit1: 2 },
  filename: { exact: 10, prefix: 5, edit1: 2 },
} as const;

type CustomSearchField = keyof typeof MATCH_WEIGHTS;
type PositiveMatch = Exclude<AssetSearchMatch, "phrase" | "negative">;

const FIELD_PRIORITY: readonly CustomSearchField[] = [
  "label",
  "name",
  "alias",
  "synonym",
  "keyword",
  "description",
  "group",
  "filename",
];
const FIELD_PRIORITY_INDEX = new Map(FIELD_PRIORITY.map((field, index) => [field, index]));
const MATCH_PRIORITY: Readonly<Record<PositiveMatch, number>> = {
  exact: 0,
  prefix: 1,
  edit1: 2,
};

export function loadCustomPack(packPath: string, packNameOverride?: string): LoadedCustomPack {
  const resolvedPath = resolve(packPath);
  if (!existsSync(resolvedPath)) {
    throw new Error(`Asset pack path does not exist: ${resolvedPath}`);
  }
  const info = statSync(resolvedPath);
  const packDir = info.isFile() ? dirname(resolvedPath) : resolvedPath;
  const realPackRoot = realpathSync(packDir);
  const manifestPath = info.isFile()
    ? resolvedPath
    : existsSync(join(packDir, "manifest.json"))
      ? join(packDir, "manifest.json")
      : null;

  const fallbackPackName = packNameOverride ?? basename(packDir);
  if (manifestPath) {
    return loadCustomPackFromManifest(packDir, realPackRoot, manifestPath, fallbackPackName, packNameOverride);
  }
  return loadCustomPackFromDirectory(packDir, realPackRoot, fallbackPackName);
}

function loadCustomPackFromManifest(
  packDir: string,
  realPackRoot: string,
  manifestPath: string,
  fallbackPackName: string,
  packNameOverride?: string,
): LoadedCustomPack {
  const realManifestPath = assertContainedPackPath(
    realPackRoot,
    manifestPath,
    "file",
    `Custom asset pack manifest '${manifestPath}'`,
  );
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(realManifestPath, "utf8"));
  } catch (error) {
    throw new Error(`Invalid custom asset pack manifest '${manifestPath}': ${error instanceof Error ? error.message : String(error)}`);
  }

  // Canonical packs share version checking and the legacy input adapter.
  if (
    typeof raw === "object"
    && raw !== null
    && !Array.isArray(raw)
    && [2, 3].includes((raw as Record<string, unknown>).schema_version as number)
  ) {
    const parsed = parseAssetManifest(raw);
    const packName = packNameOverride ?? parsed.pack ?? fallbackPackName;
    const assets: LoadedCustomPackAsset[] = (parsed.assets as AssetDescriptor[]).map((item) => {
      const filePath = resolvePackAssetFile(packDir, realPackRoot, item.filename, manifestPath);
      const data = readFileSync(filePath);
      const mimeType = detectImageMimeType(data, item.filename);
      const descriptor: CustomAssetDescriptor = {
        id: item.id,
        pack: packName,
        name: item.name,
        filename: item.filename,
        mimeType,
        group: item.group,
        aliases: [...item.aliases],
        label: item.label,
        description: item.description,
        keywords: [...item.keywords],
        synonyms: [...item.synonyms],
        negative_keywords: [...item.negative_keywords],
        custom: true,
      };
      return {
        id: item.id,
        filename: item.filename,
        data,
        mimeType,
        group: item.group,
        name: item.name,
        code: item.code,
        groupIndex: item.group_index,
        iconIndex: item.icon_index,
        aliases: [...item.aliases],
        descriptor,
      };
    });
    return { pack: packName, dir: packDir, assets, digest: customCatalogDigest(assets) };
  }

  // Lightweight custom pack manifest (object with `assets` array, or plain array).
  let packName = fallbackPackName;
  let packDescription: string | undefined;
  let rawItems: unknown[];
  if (Array.isArray(raw)) {
    rawItems = raw;
  } else if (typeof raw === "object" && raw !== null) {
    const obj = raw as Record<string, unknown>;
    if (obj.schema_version !== undefined && obj.schema_version !== 1) {
      throw new Error(`Unsupported schema_version in ${manifestPath}. Use lightweight v1 or canonical v2/v3.`);
    }
    if (!Array.isArray(obj.assets)) {
      throw new Error(`Invalid custom asset pack manifest '${manifestPath}': manifest.assets must be an array.`);
    }
    if (!packNameOverride) {
      if (typeof obj.pack === "string" && obj.pack.trim()) {
        packName = obj.pack.trim();
      } else if (typeof obj.name === "string" && obj.name.trim()) {
        packName = obj.name.trim();
      }
    }
    if (typeof obj.description === "string" && obj.description.trim()) {
      packDescription = obj.description.trim();
    }
    rawItems = obj.assets;
  } else {
    throw new Error(`Invalid custom asset pack manifest '${manifestPath}': expected a JSON object or array.`);
  }

  const parsedItems: CustomAssetManifestItem[] = rawItems.map((entry, index) =>
    parseCustomManifestItem(entry, `${manifestPath}#assets[${index}]`),
  );

  // Validate duplicate ids/codes/aliases cleanly.
  const manifestItemsForValidation: AssetManifestItem[] = parsedItems.map((item) => ({
    id: item.id,
    filename: item.filename,
    name: item.name,
    group: item.group,
    code: item.code,
    group_index: item.group_index,
    icon_index: item.icon_index,
    aliases: item.aliases,
  }));
  validateAssetManifestItems(manifestItemsForValidation, packName);

  const assets: LoadedCustomPackAsset[] = parsedItems.map((item) => {
    const filePath = resolvePackAssetFile(packDir, realPackRoot, item.filename, manifestPath);
    const data = readFileSync(filePath);
    const mimeType = detectImageMimeType(data, item.filename);
    const name = item.name ?? item.id;
    const group = item.group ?? packName;
    const aliases = [...(item.aliases ?? [])];
    const descriptor: CustomAssetDescriptor = {
      id: item.id,
      pack: packName,
      name,
      filename: item.filename,
      mimeType,
      group,
      aliases,
      label: item.label ?? humanizeIdentifier(name),
      description: item.description ?? "",
      keywords: uniqueStrings([...englishTerms(item.keywords), ...(item.tags ?? [])]),
      synonyms: englishTerms(item.synonyms),
      negative_keywords: englishTerms(item.negative_keywords),
      custom: true,
    };

    return {
      id: item.id,
      filename: item.filename,
      data,
      mimeType,
      group,
      name,
      ports: item.ports,
      code: item.code ?? "",
      groupIndex: item.group_index ?? null,
      iconIndex: item.icon_index ?? null,
      aliases,
      descriptor,
    };
  });

  return {
    pack: packName,
    dir: packDir,
    ...(packDescription ? { description: packDescription } : {}),
    assets,
    digest: customCatalogDigest(assets),
  };
}

function loadCustomPackFromDirectory(
  packDir: string,
  realPackRoot: string,
  packName: string,
): LoadedCustomPack {
  const candidates: Array<{ relPath: string; absPath: string; group: string }> = [];
  const collectDir = (dir: string, relPrefix: string, group: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => codeUnitCompare(a.name, b.name))) {
      if (!entry.isFile() && !entry.isSymbolicLink()) continue;
      if (!isSupportedImageFilename(entry.name)) continue;
      const candidatePath = join(dir, entry.name);
      let info;
      try {
        info = statSync(candidatePath);
      } catch {
        throw new Error(`Custom asset pack entry '${candidatePath}' in pack '${packName}' cannot be read.`);
      }
      if (!info.isFile()) {
        if (entry.isSymbolicLink()) {
          // Still check containment if a symlinked image-named path points to a directory outside root.
          assertContainedPackPath(
            realPackRoot,
            candidatePath,
            "file",
            `Custom asset file '${candidatePath}' in pack '${packName}'`,
          );
        }
        continue;
      }
      const realCandidate = assertContainedPackPath(
        realPackRoot,
        candidatePath,
        "file",
        `Custom asset file '${candidatePath}' in pack '${packName}'`,
      );
      candidates.push({
        relPath: relPrefix ? `${relPrefix}/${entry.name}` : entry.name,
        absPath: realCandidate,
        group,
      });
    }
  };

  const svgSubdir = join(packDir, "svg");
  if (existsSync(svgSubdir)) {
    const svgInfo = statSync(svgSubdir);
    if (svgInfo.isDirectory()) {
      const realSvgSubdir = assertContainedPackPath(
        realPackRoot,
        svgSubdir,
        "dir",
        `Custom asset pack svg directory '${svgSubdir}'`,
      );
      collectDir(realSvgSubdir, "svg", packName);
    }
  }
  collectDir(realPackRoot, "", packName);

  const byId = new Map<string, LoadedCustomPackAsset>();
  for (const candidate of candidates) {
    const id = stripImageExtension(basename(candidate.relPath));
    const data = readFileSync(candidate.absPath);
    const mimeType = detectImageMimeType(data, candidate.relPath);
    const label = humanizeIdentifier(id);
    const tokens = normalizeAssetSearchText(id).split(" ").filter(Boolean);
    const descriptor: CustomAssetDescriptor = {
      id,
      pack: packName,
      name: id,
      filename: candidate.relPath,
      mimeType,
      group: candidate.group,
      aliases: [],
      label,
      description: `Custom ${mimeType === "image/svg+xml" ? "SVG" : mimeType.replace("image/", "").toUpperCase()} asset from pack '${packName}'.`,
      keywords: tokens,
      synonyms: [],
      negative_keywords: [],
      custom: true,
    };
    byId.set(id, {
      id,
      filename: candidate.relPath,
      data,
      mimeType,
      group: candidate.group,
      name: id,
      code: "",
      groupIndex: null,
      iconIndex: null,
      aliases: [],
      descriptor,
    });
  }

  const assets = Array.from(byId.values()).sort((left, right) => codeUnitCompare(left.id, right.id));
  return {
    pack: packName,
    dir: packDir,
    assets,
    digest: customCatalogDigest(assets),
  };
}

export interface CustomPackSearchOptions {
  group?: string;
}

export function searchCustomPack(
  query: string,
  pack: LoadedCustomPack,
  options: CustomPackSearchOptions = {},
): RankedCustomSearchHit[] {
  const normalizedQuery = normalizeAssetSearchText(query);
  if (!normalizedQuery) {
    return [];
  }
  const selectedGroup = options.group !== undefined ? normalizeGroupSlug(options.group) : null;
  const querySequence = normalizedQuery.split(" ");
  const queryTokens = [...new Set(querySequence)];
  const hits: RankedCustomSearchHit[] = [];

  for (const asset of pack.assets) {
    if (selectedGroup && normalizeGroupSlug(asset.descriptor.group) !== selectedGroup) {
      continue;
    }
    const scored = scoreCustomDescriptor(
      asset.descriptor,
      normalizedQuery,
      querySequence,
      queryTokens,
      pack.digest,
    );
    if (scored) {
      hits.push(scored);
    }
  }
  return hits;
}

function scoreCustomDescriptor(
  descriptor: CustomAssetDescriptor,
  normalizedQuery: string,
  querySequence: readonly string[],
  queryTokens: readonly string[],
  catalogDigest: string,
): RankedCustomSearchHit | null {
  const identityAliases = uniqueStrings([
    ...descriptor.aliases,
    descriptor.name,
    descriptor.group && descriptor.name ? `${descriptor.group}:${descriptor.name}` : "",
    `${descriptor.pack}:${descriptor.id}`,
  ]);

  const fields = buildCustomSearchFields(descriptor);
  const reasons: AssetSearchReason[] = [];
  let exactClass = 0;

  const normalizedId = normalizeAssetSearchText(descriptor.id);
  if (normalizedQuery === normalizedId) {
    exactClass = 3;
    reasons.push({ field: "id", query_term: normalizedQuery, matched_term: normalizedId, match: "exact", delta: 10_000 });
  } else {
    const identityAlias = identityAliases.find((alias) => normalizeAssetSearchText(alias) === normalizedQuery);
    if (identityAlias !== undefined) {
      exactClass = 2;
      reasons.push({
        field: "alias",
        query_term: normalizedQuery,
        matched_term: normalizeAssetSearchText(identityAlias),
        match: "exact",
        delta: 10_000,
      });
    }
  }

  if (querySequence.length >= 2) {
    const phrase = fields
      .filter(({ field }) => field === "label" || field === "alias" || field === "synonym" || field === "keyword")
      .find(({ normalized }) => normalized === normalizedQuery);
    if (phrase) {
      reasons.push({
        field: phrase.path,
        query_term: normalizedQuery,
        matched_term: phrase.normalized,
        match: "phrase",
        delta: 100,
      });
    }
  }

  let matchedTokenCount = 0;
  for (const queryToken of queryTokens) {
    let best: {
      field: CustomSearchField;
      path: string;
      queryTerm: string;
      matchedTerm: string;
      match: PositiveMatch;
      delta: number;
      valueIndex: number;
    } | null = null;

    for (const fieldValue of fields) {
      for (const matchedTerm of fieldValue.tokens) {
        const match = positiveMatch(queryToken, matchedTerm);
        if (!match) continue;
        const witness = {
          field: fieldValue.field,
          path: fieldValue.path,
          queryTerm: queryToken,
          matchedTerm,
          match,
          delta: MATCH_WEIGHTS[fieldValue.field][match],
          valueIndex: fieldValue.valueIndex,
        };
        if (
          !best
          || witness.delta > best.delta
          || (witness.delta === best.delta && (
            MATCH_PRIORITY[witness.match] < MATCH_PRIORITY[best.match]
            || (MATCH_PRIORITY[witness.match] === MATCH_PRIORITY[best.match] && (
              (FIELD_PRIORITY_INDEX.get(witness.field) ?? 99) < (FIELD_PRIORITY_INDEX.get(best.field) ?? 99)
              || ((FIELD_PRIORITY_INDEX.get(witness.field) ?? 99) === (FIELD_PRIORITY_INDEX.get(best.field) ?? 99)
                && codeUnitCompare(witness.matchedTerm, best.matchedTerm) < 0)
            ))
          ))
        ) {
          best = witness;
        }
      }
    }

    if (best) {
      matchedTokenCount += 1;
      if (best.match === "exact" && exactClass === 0) {
        exactClass = 1;
      }
      reasons.push({
        field: best.path,
        query_term: best.queryTerm,
        matched_term: best.matchedTerm,
        match: best.match,
        delta: best.delta,
      });
    }
  }

  for (const term of new Set(descriptor.negative_keywords.map(normalizeAssetSearchText))) {
    if (term && (" " + normalizedQuery + " ").includes(" " + term + " ")) {
      reasons.push({ field: "negative_keywords", query_term: term, matched_term: term, match: "negative", delta: -100 });
    }
  }
  reasons.sort((left, right) => (
    right.delta - left.delta
    || codeUnitCompare(left.field, right.field)
    || codeUnitCompare(left.query_term, right.query_term)
    || codeUnitCompare(left.matched_term, right.matched_term)
  ));
  const score = reasons.reduce((total, item) => total + item.delta, 0);
  if (score <= 0) {
    return null;
  }

  return {
    result: {
      id: descriptor.id,
      pack: descriptor.pack,
      score,
      reasons,
      catalog_sha256: catalogDigest,
    },
    descriptor,
    exactClass,
    matchedTokenCount,
  };
}

function buildCustomSearchFields(descriptor: CustomAssetDescriptor) {
  const fields: Array<{
    field: CustomSearchField;
    path: string;
    normalized: string;
    tokens: string[];
    valueIndex: number;
  }> = [];

  const add = (
    field: CustomSearchField,
    path: string,
    values: readonly string[],
  ) => {
    values.forEach((value, valueIndex) => {
      if (!value) return;
      const normalized = normalizeAssetSearchText(value);
      if (!normalized) return;
      fields.push({
        field,
        path,
        normalized,
        tokens: normalized.split(" "),
        valueIndex,
      });
    });
  };

  add("label", "label", [descriptor.label]);
  add("name", "name", [descriptor.name, descriptor.id]);
  add("alias", "aliases", descriptor.aliases);
  add("synonym", "synonyms", descriptor.synonyms);
  add("keyword", "keywords", descriptor.keywords);
  add("description", "description", [descriptor.description]);
  add("group", "group", [descriptor.group]);
  add("filename", "filename", [stripImageExtension(basename(descriptor.filename))]);
  return fields;
}

function positiveMatch(queryTerm: string, matchedTerm: string): PositiveMatch | null {
  if (queryTerm === matchedTerm) {
    return "exact";
  }
  const queryLength = [...queryTerm].length;
  const matchedLength = [...matchedTerm].length;
  if (
    Math.min(queryLength, matchedLength) >= 4
    && (queryTerm.startsWith(matchedTerm) || matchedTerm.startsWith(queryTerm))
  ) {
    return "prefix";
  }
  if (
    Math.min(queryLength, matchedLength) >= 5
    && sameSearchScript(queryTerm, matchedTerm)
    && levenshteinCodePoints(queryTerm, matchedTerm) === 1
  ) {
    return "edit1";
  }
  return null;
}

function sameSearchScript(left: string, right: string): boolean {
  const latin = /^\p{Script=Latin}+$/u;
  return latin.test(left) && latin.test(right);
}

function levenshteinCodePoints(left: string, right: string): number {
  const a = [...left];
  const b = [...right];
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let leftIndex = 1; leftIndex <= a.length; leftIndex += 1) {
    const current = [leftIndex];
    for (let rightIndex = 1; rightIndex <= b.length; rightIndex += 1) {
      current[rightIndex] = Math.min(
        current[rightIndex - 1] + 1,
        previous[rightIndex] + 1,
        previous[rightIndex - 1] + (a[leftIndex - 1] === b[rightIndex - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[b.length];
}

function parseCustomManifestItem(raw: unknown, context: string): CustomAssetManifestItem {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new Error(`Invalid custom asset pack item at ${context}: expected an object.`);
  }
  const item = raw as Record<string, unknown>;
  if (typeof item.id !== "string" || item.id.trim().length === 0) {
    throw new Error(`Invalid custom asset pack item at ${context}: id must be a non-empty string.`);
  }
  if (typeof item.filename !== "string" || !isSafeRelativeImageFilename(item.filename)) {
    throw new Error(
      `Invalid custom asset pack item at ${context}: filename must be a safe relative image path (${SUPPORTED_IMAGE_EXTENSIONS.join(", ")}).`,
    );
  }
  const parsed: CustomAssetManifestItem = {
    id: item.id,
    filename: item.filename,
  };
  if (item.ports !== undefined) {
    checkAssetPorts(item.ports, context);
    parsed.ports = item.ports;
  }
  if (item.name !== undefined) parsed.name = requireString(item.name, `${context}.name`);
  if (item.group !== undefined) parsed.group = requireString(item.group, `${context}.group`);
  if (item.code !== undefined) parsed.code = requireString(item.code, `${context}.code`);
  if (item.group_index !== undefined) parsed.group_index = requirePositiveInt(item.group_index, `${context}.group_index`);
  if (item.icon_index !== undefined) parsed.icon_index = requirePositiveInt(item.icon_index, `${context}.icon_index`);
  if (item.viewBox !== undefined) parsed.viewBox = requireString(item.viewBox, `${context}.viewBox`);
  if (item.colors !== undefined) parsed.colors = requireStringArray(item.colors, `${context}.colors`);
  if (item.aliases !== undefined) parsed.aliases = requireStringArray(item.aliases, `${context}.aliases`);
  if (item.label !== undefined) parsed.label = requireString(item.label, `${context}.label`);
  if (item.labels !== undefined) parsed.label = legacyEnglishText(item.labels, `${context}.labels`, parsed.label);
  if (item.description !== undefined) parsed.description = requireString(item.description, `${context}.description`);
  if (item.descriptions !== undefined) parsed.description = legacyEnglishText(item.descriptions, `${context}.descriptions`, parsed.description);
  if (item.keywords !== undefined) parsed.keywords = parseOptionalTerms(item.keywords, `${context}.keywords`);
  if (item.negative_keywords !== undefined) parsed.negative_keywords = parseOptionalTerms(item.negative_keywords, `${context}.negative_keywords`);
  if (item.synonyms !== undefined) parsed.synonyms = parseOptionalTerms(item.synonyms, `${context}.synonyms`);
  if (item.tags !== undefined) parsed.tags = requireStringArray(item.tags, `${context}.tags`);
  return parsed;
}

const PACK_WINDOWS_DRIVE_PREFIX = /^[A-Za-z]:/;

function isInsideCanonicalPackRoot(realPackRoot: string, realTarget: string): boolean {
  const rel = relative(realPackRoot, realTarget);
  return rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

function assertContainedPackPath(
  realPackRoot: string,
  candidatePath: string,
  expectedKind: "file" | "dir",
  label: string,
): string {
  const info = statSync(candidatePath);
  const realTarget = realpathSync(candidatePath);
  if (!isInsideCanonicalPackRoot(realPackRoot, realTarget)) {
    throw new Error(`${label} resolves outside the pack root directory '${realPackRoot}'.`);
  }
  if (expectedKind === "file" && !info.isFile()) {
    throw new Error(`${label} must be a regular file.`);
  }
  if (expectedKind === "dir" && !info.isDirectory()) {
    throw new Error(`${label} must be a directory.`);
  }
  return realTarget;
}

function resolvePackAssetFile(
  packDir: string,
  realPackRoot: string,
  filename: string,
  manifestPath: string,
): string {
  if (!isSafeRelativeImageFilename(filename)) {
    throw new Error(`Asset file '${filename}' listed in '${manifestPath}' escapes or is invalid for pack '${packDir}'.`);
  }
  const segments = filename.replaceAll("\\", "/").split("/");
  const direct = join(packDir, ...segments);
  if (existsSync(direct)) {
    return assertContainedPackPath(
      realPackRoot,
      direct,
      "file",
      `Asset file '${filename}' listed in '${manifestPath}'`,
    );
  }
  if (segments.length === 1) {
    const inSvg = join(packDir, "svg", segments[0]);
    if (existsSync(inSvg)) {
      return assertContainedPackPath(
        realPackRoot,
        inSvg,
        "file",
        `Asset file '${filename}' listed in '${manifestPath}'`,
      );
    }
  }
  throw new Error(`Asset file '${filename}' listed in '${manifestPath}' was not found under '${packDir}'.`);
}

function isSafeRelativeImageFilename(value: string): boolean {
  if (
    !value
    || value.includes("\0")
    || isAbsolute(value)
    || value.startsWith("/")
    || value.startsWith("\\")
    || PACK_WINDOWS_DRIVE_PREFIX.test(value)
  ) {
    return false;
  }
  const normalized = value.replaceAll("\\", "/");
  const segments = normalized.split("/");
  if (segments.some((segment) => segment === "" || segment === "." || segment === "..")) {
    return false;
  }
  return isSupportedImageFilename(normalized);
}

function isSupportedImageFilename(filename: string): boolean {
  return mimeTypeFromFilename(filename) !== undefined;
}

function stripImageExtension(filename: string): string {
  return filename.replace(/\.(svg|png|jpe?g|webp)$/i, "");
}

function humanizeIdentifier(value: string): string {
  return value
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
}

function requireString(value: unknown, context: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${context} must be a non-empty string.`);
  }
  return value;
}

function requirePositiveInt(value: unknown, context: string): number {
  if (!Number.isInteger(value) || Number(value) <= 0) {
    throw new Error(`${context} must be a positive integer.`);
  }
  return value as number;
}

function requireStringArray(value: unknown, context: string): string[] {
  if (!Array.isArray(value)) {
    throw new Error(`${context} must be an array of strings.`);
  }
  return value.map((item, index) => requireString(item, `${context}[${index}]`));
}

// Lightweight v1 already preferred the localized English value over the flat fallback.
function legacyEnglishText(value: unknown, context: string, fallback?: string): string | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`${context} must be an object.`);
  }
  const record = value as Record<string, unknown>;
  if (record.en !== undefined) return requireString(record.en, `${context}.en`);
  if (fallback !== undefined || !Object.keys(record).length) return fallback;
  throw new Error(`${context} needs an English value. Supply a plain string or the legacy .en field.`);
}

function parseOptionalTerms(value: unknown, context: string): string[] | Partial<AssetLocalizedTerms> {
  if (Array.isArray(value)) {
    return requireStringArray(value, context);
  }
  if (typeof value === "object" && value !== null) {
    const record = value as Record<string, unknown>;
    if (record.en === undefined && Object.keys(record).length) {
      throw new Error(`${context} needs English terms. Supply an array or the legacy .en field.`);
    }
    const result: Partial<AssetLocalizedTerms> = {};
    if (record.en !== undefined) result.en = requireStringArray(record.en, `${context}.en`);
    return result;
  }
  throw new Error(`${context} must be an array of strings or a legacy object with English terms in .en.`);
}

function englishTerms(value: CustomAssetManifestItem["keywords"]): string[] {
  return Array.isArray(value) ? value : value?.en ?? [];
}

function uniqueStrings(values: readonly string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

function customCatalogDigest(assets: readonly LoadedCustomPackAsset[]): string {
  const canonical = [...assets]
    .sort((left, right) => codeUnitCompare(left.id, right.id))
    .map((asset) => asset.descriptor);
  return createHash("sha256")
    .update(Buffer.from(JSON.stringify(canonical).normalize("NFC"), "utf8"))
    .digest("hex");
}
