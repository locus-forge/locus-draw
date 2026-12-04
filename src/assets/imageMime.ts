import { extname } from "node:path";

export const SUPPORTED_IMAGE_MIME_TYPES = [
  "image/svg+xml",
  "image/png",
  "image/jpeg",
  "image/webp",
] as const;

export type ImageMimeType = (typeof SUPPORTED_IMAGE_MIME_TYPES)[number];

export const DEFAULT_IMAGE_EXTENSIONS = [".svg", ".png"] as const;
export const SUPPORTED_IMAGE_EXTENSIONS = [".svg", ".png", ".jpg", ".jpeg", ".webp"] as const;

const EXTENSION_MIME: Readonly<Record<string, ImageMimeType>> = {
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

/**
 * Detect image MIME type from magic bytes, falling back to filename extension
 * and finally `image/svg+xml`.
 */
export function detectImageMimeType(data: Uint8Array, filename?: string): ImageMimeType {
  if (isPng(data)) {
    return "image/png";
  }
  if (isJpeg(data)) {
    return "image/jpeg";
  }
  if (isWebp(data)) {
    return "image/webp";
  }
  if (isSvg(data)) {
    return "image/svg+xml";
  }
  if (filename) {
    const ext = extname(filename).toLowerCase();
    const mapped = EXTENSION_MIME[ext];
    if (mapped) {
      return mapped;
    }
  }
  return "image/svg+xml";
}

export function mimeTypeFromFilename(filename: string): ImageMimeType | undefined {
  return EXTENSION_MIME[extname(filename).toLowerCase()];
}

export function fileIdPrefixForMimeType(mimeType: string): string {
  switch (mimeType.toLowerCase()) {
    case "image/svg+xml":
      return "svg";
    case "image/png":
      return "png";
    case "image/jpeg":
      return "jpeg";
    case "image/webp":
      return "webp";
    default:
      return "img";
  }
}

/**
 * Replace `currentColor` tokens inside a monochrome SVG buffer with a concrete color.
 * Returns the original bytes untouched for non-SVG data or SVGs without `currentColor`.
 */
export function tintSvgBytes(data: Buffer, mimeType: string, tint?: string): Buffer {
  if (!tint || mimeType !== "image/svg+xml") {
    return data;
  }
  const source = data.toString("utf8");
  if (!source.includes("currentColor")) {
    return data;
  }
  return Buffer.from(source.replaceAll("currentColor", tint), "utf8");
}

function isPng(data: Uint8Array): boolean {
  return (
    data.length >= 8
    && data[0] === 0x89
    && data[1] === 0x50
    && data[2] === 0x4e
    && data[3] === 0x47
    && data[4] === 0x0d
    && data[5] === 0x0a
    && data[6] === 0x1a
    && data[7] === 0x0a
  );
}

function isJpeg(data: Uint8Array): boolean {
  return data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff;
}

function isWebp(data: Uint8Array): boolean {
  return (
    data.length >= 12
    && data[0] === 0x52
    && data[1] === 0x49
    && data[2] === 0x46
    && data[3] === 0x46
    && data[8] === 0x57
    && data[9] === 0x45
    && data[10] === 0x42
    && data[11] === 0x50
  );
}

function isSvg(data: Uint8Array): boolean {
  if (data.length === 0) {
    return false;
  }
  const head = Buffer.from(data.subarray(0, Math.min(data.length, 512)))
    .toString("utf8")
    .replace(/^\uFEFF/, "")
    .trimStart();
  if (/^<svg[\s>]/i.test(head)) {
    return true;
  }
  return (/^(?:<\?xml|<!doctype\s+svg|<!--)/i.test(head)) && /<svg[\s>]/i.test(head);
}
