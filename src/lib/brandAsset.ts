export type AssetKind = "logo" | "icon";
export function isAssetKind(value: string): value is AssetKind {
  return value === "logo" || value === "icon";
}

export type Inspection = { ok: true; mime: "image/png" | "image/svg+xml"; width?: number; height?: number } | { ok: false; error: string };

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const MIN_SIDE = 32;
const MAX_SIDE = 4096;
const MIN_ICON_SIDE = 64;

function isPng(bytes: Uint8Array): boolean {
  return PNG_SIGNATURE.every((b, i) => bytes[i] === b);
}

function readUint32(bytes: Uint8Array, at: number): number {
  return ((bytes[at] ?? 0) * 2 ** 24) + ((bytes[at + 1] ?? 0) << 16) + ((bytes[at + 2] ?? 0) << 8) + (bytes[at + 3] ?? 0);
}

const SVG_START = /^(?:<\?xml[^>]*\?>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg[\s>]/i;
const SVG_FORBIDDEN: [RegExp, string][] = [
  [/<script/i, "scripts"],
  [/<foreignObject/i, "foreignObject"],
  [/<(?:iframe|object|embed|image)\b/i, "embedded content"],
  [/<!ENTITY|<!DOCTYPE/i, "entity or doctype declarations"],
  [/javascript:/i, "javascript links"],
  [/\son[a-z]+\s*=/i, "event handlers"],
  [/(?:xlink:)?href\s*=\s*["'](?!#)/i, "external or data links"],
  [/url\(\s*["']?(?!#)/i, "external url() references"],
  [/@import/i, "@import"],
];

/**
 * Checks an uploaded file by its content, never by its name or declared type.
 * PNG is checked for size in pixels. SVG is refused if it holds scripts or outside references.
 */
export function inspectImage(kind: AssetKind, bytes: Uint8Array, maxBytes: number): Inspection {
  if (bytes.length === 0) return { ok: false, error: "The file is empty." };
  if (bytes.length > maxBytes) {
    return { ok: false, error: `The file is ${Math.ceil(bytes.length / 1024)} KB. The limit is ${Math.floor(maxBytes / 1024)} KB.` };
  }
  if (isPng(bytes)) {
    if (bytes.length < 24) return { ok: false, error: "The PNG file is damaged." };
    const width = readUint32(bytes, 16);
    const height = readUint32(bytes, 20);
    if (width < MIN_SIDE || height < MIN_SIDE) return { ok: false, error: `The image is ${width}x${height}. Each side must be at least ${MIN_SIDE} pixels.` };
    if (width > MAX_SIDE || height > MAX_SIDE) return { ok: false, error: `The image is ${width}x${height}. Each side must be at most ${MAX_SIDE} pixels.` };
    if (kind === "icon" && (width !== height || width < MIN_ICON_SIDE)) {
      return { ok: false, error: `The icon must be square and at least ${MIN_ICON_SIDE} pixels. This one is ${width}x${height}.` };
    }
    return { ok: true, mime: "image/png", width, height };
  }
  const text = new TextDecoder("utf-8").decode(bytes).trim();
  if (SVG_START.test(text) && /<\/svg>\s*$/i.test(text)) {
    if (kind === "icon") return { ok: false, error: "The icon must be a PNG file." };
    for (const [pattern, name] of SVG_FORBIDDEN) {
      if (pattern.test(text)) return { ok: false, error: `The SVG contains ${name}, which is not allowed.` };
    }
    return { ok: true, mime: "image/svg+xml" };
  }
  return { ok: false, error: "Only PNG or SVG files are accepted." };
}
