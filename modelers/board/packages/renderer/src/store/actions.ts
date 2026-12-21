/**
 * What the board's own features read apart from React: which image files the board takes and
 * where they go, a note's colour, an arrow's side by its handle, and which lines of a board file
 * a change made new. The writes are the board store's (board-store.ts), each ONE gesture.
 *
 * No DOM, no React: the unit tests run it in Node.
 */
import { SIDES, type NodeAttrs, type Side, type Size } from "@miragon/board-schema-model";

/** the image types a board links, by lower-case extension: what a browser draws in an <img> */
export const IMAGE_TYPES: Readonly<Record<string, string>> = {
  ".avif": "image/avif",
  ".gif": "image/gif",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};

/** the MIME type of an image path, undefined for any other file */
export const imageType = (path: string): string | undefined => {
  const dot = path.lastIndexOf(".");
  const extension = dot < 0 ? "" : path.slice(dot).toLowerCase();
  return Object.hasOwn(IMAGE_TYPES, extension) ? IMAGE_TYPES[extension] : undefined;
};

export const sideOf = (handle: string | null | undefined): Side | undefined =>
  SIDES.find((side) => side === handle);

// ── images ───────────────────────────────────────────────────────────────────

/** the largest image the board takes (10 MiB) */
export const IMAGE_LIMIT_BYTES = 10 * 1024 * 1024;
/** "AVIF, GIF, JPEG, …": the served types by name, for the UI */
export const IMAGE_TYPE_NAMES = [
  ...new Set(
    Object.values(IMAGE_TYPES).map((type) => type.replace(/^image\//, "").replace(/\+xml$/, "")),
  ),
]
  .map((name) => (name === "webp" ? "WebP" : name.toUpperCase()))
  .sort((a, b) => a.localeCompare(b))
  .join(", ");
/** the `accept` of a file input */
export const IMAGE_ACCEPT = Object.keys(IMAGE_TYPES).join(",");
export const ASSET_FOLDER = "assets";

/** 765 B, 11.9 KiB, 10 MiB: binary units, like the limit */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const [value, unit] = bytes < 1024 * 1024 ? [bytes / 1024, "KiB"] : [bytes / 1024 / 1024, "MiB"];
  return `${value >= 100 ? Math.round(value) : Math.round(value * 10) / 10} ${unit}`;
}

export type ImageCheck =
  { ok: true; extension: string; type: string } | { ok: false; reason: string };

/** what of a File the check reads */
export interface ImageFile {
  name: string;
  type: string;
  size: number;
}

/**
 * Whether the board takes the file as an image. The file's extension decides, like on the Live
 * Host's image route; a file without one (a pasted bitmap) goes by its MIME type.
 */
export function checkImage(file: ImageFile): ImageCheck {
  const name = file.name === "" ? "The pasted file" : file.name;
  const dot = file.name.lastIndexOf(".");
  const written = dot > 0 ? file.name.slice(dot).toLowerCase() : "";
  const extension =
    imageType(written) !== undefined
      ? written
      : written === ""
        ? Object.keys(IMAGE_TYPES).find((one) => IMAGE_TYPES[one] === file.type.toLowerCase())
        : undefined;
  if (extension === undefined) {
    return {
      ok: false,
      reason: `${name} was not added: the board takes images only (${IMAGE_TYPE_NAMES}).`,
    };
  }
  if (file.size === 0) return { ok: false, reason: `${name} was not added: the file is empty.` };
  if (file.size > IMAGE_LIMIT_BYTES) {
    // rounded up: a file just over the limit must not read "10 MiB, up to 10 MiB"
    const size = `${Math.ceil((file.size / 1024 / 1024) * 10) / 10} MiB`;
    return {
      ok: false,
      reason: `${name} was not added: it has ${size}, an image may have up to ${formatBytes(IMAGE_LIMIT_BYTES)}.`,
    };
  }
  return { ok: true, extension, type: IMAGE_TYPES[extension] ?? file.type };
}

/**
 * What an image's name keeps in the path of its new file.
 */
class AssetName {
  constructor(private readonly text: string) {}

  /** `text` without the dashes and dots at its two ends */
  withoutEdgeMarks(): string {
    const { text } = this;
    const mark = (index: number): boolean => text[index] === "-" || text[index] === ".";
    let start = 0;
    let end = text.length;
    while (start < end && mark(start)) start++;
    while (end > start && mark(end - 1)) end--;
    return text.slice(start, end);
  }
}

/**
 * The repository path a new image gets: `assets/<name>`, the name reduced to letters, digits,
 * dot, dash and underscore, and numbered when the path is taken (an image never replaces a file).
 */
export function assetPath(
  name: string,
  extension: string,
  taken: (path: string) => boolean,
): string {
  const base = name.slice(Math.max(name.lastIndexOf("/"), name.lastIndexOf("\\")) + 1);
  const dot = base.lastIndexOf(".");
  const stem =
    new AssetName(
      (dot > 0 ? base.slice(0, dot) : base)
        .normalize("NFKD")
        .replace(/[^A-Za-z0-9._-]+/g, "-")
        .replace(/-{2,}/g, "-"),
    )
      .withoutEdgeMarks()
      .toLowerCase() || "image";
  for (let count = 1; ; count++) {
    const path = `${ASSET_FOLDER}/${stem}${count === 1 ? "" : `-${count}`}${extension}`;
    if (!taken(path)) return path;
  }
}

/** what the name check asks of a host's images: `BoardImages` (host/types.ts), as far as it reads it */
export interface ImageNames {
  read(path: string): unknown;
  taken?: ((path: string) => boolean) | undefined;
}

/**
 * Whether a path is in use, as `assetPath` asks it: the host's own answer where it gives one
 * (`taken`), else whether the host has the bytes (`read`). A host that loads its images when a
 * node shows them has no bytes for a file nobody looks at, so only `taken` keeps a new image from
 * replacing such a file.
 */
export const takenIn =
  (images: ImageNames) =>
  (path: string): boolean =>
    images.taken !== undefined ? images.taken(path) : images.read(path) !== undefined;

/** the largest box a new image node gets; a larger picture is scaled down into it */
export const IMAGE_BOX: Size = { width: 480, height: 360 };

/** the size of a new image node: the picture's own proportions, never larger than IMAGE_BOX nor than the picture */
export function fitImage(natural: Size | undefined, box: Size = IMAGE_BOX): Size {
  // a picture without a size of its own (an SVG with a viewBox only)
  if (!natural || !(natural.width > 0) || !(natural.height > 0)) return { width: 320, height: 240 };
  const scale = Math.min(1, box.width / natural.width, box.height / natural.height);
  return {
    width: Math.max(24, Math.round(natural.width * scale)),
    height: Math.max(24, Math.round(natural.height * scale)),
  };
}

// ── notes ────────────────────────────────────────────────────────────────────

/** a note's ground, by the name the board file holds; "plain" is the card and is not written */
export const NOTE_COLORS = ["plain", "amber", "green", "blue", "red"] as const;
export type NoteColor = (typeof NOTE_COLORS)[number];

/**
 * `color` is an attribute of a text node that board-doc.ts does not name: the projection and the
 * codec pass every attribute through, so it travels in the board file like the others.
 */
export type NoteAttrs = NodeAttrs & { readonly color?: unknown };

export const noteColor = (attrs: NodeAttrs): NoteColor =>
  NOTE_COLORS.find((color) => color === (attrs as NoteAttrs).color) ?? "plain";

// ── what changed in a text ───────────────────────────────────────────────────

export interface LineChange {
  /** indices of the lines of `after` that `before` did not have */
  changed: number[];
  /** how many lines of `before` are gone */
  removed: number;
}

/**
 * Which lines of a file are new after a change, by content and not by position: one line per
 * element in the board file, so a moved node is exactly one line here.
 */
export function changedLines(before: string, after: string): LineChange {
  const left = new Map<string, number>();
  const beforeLines = before.split("\n");
  for (const line of beforeLines) left.set(line, (left.get(line) ?? 0) + 1);
  const changed: number[] = [];
  let kept = 0;
  after.split("\n").forEach((line, index) => {
    const count = left.get(line) ?? 0;
    if (count > 0) {
      left.set(line, count - 1);
      kept++;
    } else changed.push(index);
  });
  return { changed, removed: beforeLines.length - kept };
}
