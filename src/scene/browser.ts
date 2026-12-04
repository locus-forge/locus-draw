export { svgExportFiles } from './svgFiles.js';
import { catalogIconForFile, loadIconFile } from '../assets/browser.js';
import { semanticElementId } from '../presentation/identity.js';
import type { BinaryFiles } from '@excalidraw/excalidraw/types';
import {
  normalizeConvertedElements,
  selectOfficialSceneElements,
} from "../presentation/conversion.js";
import { hydrateSnapshot } from "./snapshot.js";
import { DrawSceneError } from "../presentation/errors.js";
import { pageBackground } from "../presentation/profiles.js";
import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";
import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { DrawSceneBuild, SceneElement } from "./types.js";

declare global {
  interface Window {
    EXCALIDRAW_ASSET_PATH?: string | string[];
  }
}

const CASCADIA_FONT = {
  family: "Cascadia",
  path: "fonts/Cascadia/CascadiaCode-Regular.woff2",
};
// Subsets published by Excalidraw 0.18.1. Register before measuring fresh text.
const excalifontSubsets = [
  ["Excalifont-Regular-a88b72a24fb54c9f94e3b5fdaa7481c9.woff2", "U+20-7e,U+a0-a3,U+a5-a6,U+a8-ab,U+ad-b1,U+b4,U+b6-b8,U+ba-ff,U+131,U+152-153,U+2bc,U+2c6,U+2da,U+2dc,U+304,U+308,U+2013-2014,U+2018-201a,U+201c-201e,U+2020,U+2022,U+2024-2026,U+2030,U+2039-203a,U+20ac,U+2122,U+2212"],
  ["Excalifont-Regular-be310b9bcd4f1a43f571c46df7809174.woff2", "U+100-130,U+132-137,U+139-149,U+14c-151,U+154-17e,U+192,U+1fc-1ff,U+218-21b,U+237,U+1e80-1e85,U+1ef2-1ef3,U+2113"],
  ["Excalifont-Regular-b9dcf9d2e50a1eaf42fc664b50a3fd0d.woff2", "U+400-45f,U+490-491,U+2116"],
  ["Excalifont-Regular-41b173a47b57366892116a575a43e2b6.woff2", "U+37e,U+384-38a,U+38c,U+38e-393,U+395-3a1,U+3a3-3a8,U+3aa-3cf,U+3d7"],
  ["Excalifont-Regular-3f2c5db56cc93c5a6873b1361d730c16.woff2", "U+2c7,U+2d8-2d9,U+2db,U+2dd,U+302,U+306-307,U+30a-30c,U+326-328,U+212e,U+2211,U+fb01-fb02"],
  ["Excalifont-Regular-349fac6ca4700ffec595a7150a0d1e1d.woff2", "U+462-463,U+472-475,U+4d8-4d9,U+4e2-4e3,U+4e6-4e9,U+4ee-4ef"],
  ["Excalifont-Regular-623ccf21b21ef6b3a0d87738f77eb071.woff2", "U+300-301,U+303"],
];
const loadedFaces = new Map<string, Promise<FontFace>>();

function sceneFontError(family: string, message: string) {
  return new DrawSceneError("Official Excalidraw fonts are unavailable.", [
    { code: "SCENE_FONT_UNAVAILABLE", path: "/renderer/fonts/" + family, message },
  ]);
}

function fontAssetUrls(path: string) {
  const configured = window.EXCALIDRAW_ASSET_PATH;
  const roots = typeof configured === "string"
    ? [configured]
    : Array.isArray(configured)
      ? configured
      : ["/"];
  return roots.filter((root) => root.length > 0).map((root) => {
    let base = root;
    if (/^\.?\//.test(base))
      base = new URL(base.replace(/^\.?\/+/, ""), window.location.origin).toString();
    return new URL(path, `${base.replace(/\/+$/, "")}/`).href;
  });
}

async function loadFace({family, path, unicodeRange}: {family: string; path: string; unicodeRange?: string}) {
  if (typeof FontFace !== "function" || !document.fonts)
    throw sceneFontError(family, "This browser does not support local font loading.");
  const urls = fontAssetUrls(path);
  if (!urls.length)
    throw sceneFontError(family, "Set window.EXCALIDRAW_ASSET_PATH to the local Excalidraw assets.");
  let failure: unknown;
  for (const url of urls) {
    try {
      const face = new FontFace(family, `url("${url}")`, unicodeRange ? {unicodeRange} : {});
      await face.load();
      document.fonts.add(face);
      await document.fonts.ready;
      return face;
    } catch (error) {
      failure = error;
    }
  }
  const detail = failure && typeof failure === "object" && "message" in failure ? failure.message : undefined;
  throw sceneFontError(family,
    `${family} could not be loaded from the configured assets${detail ? `: ${detail}` : "."}`,
  );
}

/** Load the Draw-owned fonts before native conversion, restore or editor installation. */
export async function loadSceneFonts(elements: readonly { type: string; isDeleted?: boolean; fontFamily?: number; label?: {fontFamily?: number} }[]) {
  const families = new Set(elements.flatMap(element => element.isDeleted ? []
    : [element.type === "text" ? element.fontFamily : element.label?.fontFamily]));
  const required = families.has(3) ? [CASCADIA_FONT] : [];
  if (families.has(5)) required.push(...excalifontSubsets.map(([file, unicodeRange]) => ({
    family: "Excalifont", path: "fonts/Excalifont/" + file, unicodeRange,
  })));
  await Promise.all(required.map(face => {
    if (!loadedFaces.has(face.path)) loadedFaces.set(face.path, loadFace(face).catch(error => {
      loadedFaces.delete(face.path);
      throw error;
    }));
    return loadedFaces.get(face.path);
  }));
}

/** Fresh conversion only. Saved/edited scenes must use official restore and their consumer's admission. */
export async function convertScene(build: DrawSceneBuild) {
  if (typeof document === "undefined")
    throw new DrawSceneError(
      "Official Excalidraw conversion requires a browser.",
      [
        {
          code: "BROWSER_REQUIRED",
          path: "/",
          message: "Use buildScene for pure skeleton generation.",
        },
      ],
    );
  const skeleton = selectOfficialSceneElements(
    { id: build.id, presentationProfile: build.profile },
    build.elements,
  );
  await loadSceneFonts(skeleton);
  const { convertToExcalidrawElements } = await import(
    "@excalidraw/excalidraw"
  );
  const sources = hydrateSnapshot({
    elements: skeleton,
    geometry: build.geometry,
  });
  const icons = new Map<string, { id: string; ink?: string }>();
  for (const element of sources) {
    if (element.type !== 'image') continue;
    const icon = catalogIconForFile(element.fileId), part = element.part;
    if (typeof element.fileId !== 'string' || !icon || part?.kind !== 'node' || part.role !== 'icon-image' || element.id !== semanticElementId('node', part.subjectId, part.role))
      throw new DrawSceneError('Unexpected catalog image.', [{code:'INVALID_ICON', path:'/elements/' + element.id,
        message:'A fresh image must occupy its mapped node icon slot and reference a packaged icon.'}]);
    icons.set(element.fileId, icon);
  }
  const files = Object.fromEntries(await Promise.all([...icons.values()].map(async ({ id, ink }) => {
    const file = await loadIconFile(id, ink);
    return [file.id, file];
  }))) as BinaryFiles;
  // DrawSceneBuild supplies the converter's native skeleton fields without a runtime peer import.
  const nativeSkeleton = skeleton as unknown as ExcalidrawElementSkeleton[];
  const converted: OrderedExcalidrawElement[] = convertToExcalidrawElements(nativeSkeleton, { regenerateIds: false });
  const elements = normalizeConvertedElements(converted, sources) as (OrderedExcalidrawElement & SceneElement)[];
  return {
    type: "excalidraw",
    version: 2,
    source: "locus-draw",
    elements,
    appState: {
      exportEmbedScene: false,
      exportBackground: true,
      viewBackgroundColor:
        pageBackground(build.profile),
      exportWithDarkMode: false,
    },
    files,
  };
}
