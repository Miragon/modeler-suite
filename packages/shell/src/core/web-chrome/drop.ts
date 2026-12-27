/** Why a drag cannot be dropped (guide §9 Drop forbidden); `messages.dropForbidden` words each one. */
export type DropForbiddenReason = "multiple" | "type" | "dialog";

/** One entry of `DataTransfer.items` as a drag shows it (names are not readable before the drop). */
export interface DragItemLike {
  kind: string;
  type: string;
}

export interface DragContext {
  /** `DropZoneOptions.accept`: extensions (".storm") and MIME types ("application/json", "text/*"). */
  accept: readonly string[];
  /** `DropZoneOptions.multiple`. */
  multiple: boolean;
  /** A modal dialog is open (the shell's dialog test, as for the keys). */
  dialogOpen: boolean;
}

/** What the drop zone shows for the drag over the page right now (guide §9). */
export type DragVerdict =
  { state: "none" } | { state: "over" } | { state: "forbidden"; reason: DropForbiddenReason };

/**
 * An accept list read as `<input accept>` reads its tokens: trimmed, lower case, blanks dropped;
 * "." starts an extension, "/" marks a MIME type.
 */
class AcceptList {
  readonly extensions: readonly string[];
  readonly mimeTypes: readonly string[];

  constructor(accept: readonly string[]) {
    const entries = accept
      .map((entry) => entry.trim().toLowerCase())
      .filter((entry) => entry !== "");
    this.extensions = entries.filter((entry) => entry.startsWith("."));
    this.mimeTypes = entries.filter((entry) => !entry.startsWith(".") && entry.includes("/"));
  }

  matchesMimeType(type: string): boolean {
    const normalized = type.trim().toLowerCase();
    if (normalized === "") return false;
    return this.mimeTypes.some((entry) =>
      entry.endsWith("/*") ? normalized.startsWith(entry.slice(0, -1)) : normalized === entry,
    );
  }
}

/**
 * The drop zone's state for a drag (guide §9, Drag-over and Drop forbidden):
 *
 * - `none`: no item of kind `file` (a palette drag, selected text): the drop zone stays out of it.
 * - `forbidden` / `dialog`: a modal dialog is open.
 * - `forbidden` / `multiple`: more than one file and `multiple` is false.
 * - `forbidden` / `type`: `accept` lists at least one MIME type and every file item carries a
 *   non-empty type that none of them matches (`type/*` wildcards included). Extensions cannot be
 *   checked before the drop, and an empty type (".storm" has none) never forbids.
 * - `over` otherwise.
 */
export function dragVerdict(items: readonly DragItemLike[], context: DragContext): DragVerdict {
  const files = items.filter((item) => item.kind === "file");
  if (files.length === 0) return { state: "none" };
  if (context.dialogOpen) return { state: "forbidden", reason: "dialog" };
  if (files.length > 1 && !context.multiple) return { state: "forbidden", reason: "multiple" };
  const acceptList = new AcceptList(context.accept);
  const foreignType = (item: DragItemLike) =>
    item.type.trim() !== "" && !acceptList.matchesMimeType(item.type);
  if (acceptList.mimeTypes.length > 0 && files.every(foreignType))
    return { state: "forbidden", reason: "type" };
  return { state: "over" };
}

/**
 * A dropped file matches `accept` like `<input accept>`: an entry starting with "." matches the
 * end of the name (case-insensitive), an entry with "/" the MIME type exactly or as `type/*`; an
 * empty `accept` matches every file.
 */
export function acceptsFile(
  file: { name: string; type: string },
  accept: readonly string[],
): boolean {
  const acceptList = new AcceptList(accept);
  if (acceptList.extensions.length === 0 && acceptList.mimeTypes.length === 0) return true;
  const name = file.name.toLowerCase();
  return (
    acceptList.extensions.some((extension) => name.endsWith(extension)) ||
    acceptList.matchesMimeType(file.type)
  );
}
