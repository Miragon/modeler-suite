/** The native file extension: Structurizr DSL under a name of its own. */
export const NATIVE_EXTENSION = ".c4";

/** The extension of Structurizr DSL files. */
export const STRUCTURIZR_EXTENSION = ".dsl";

/** What the Structurizr DSL export downloads: the name Structurizr's own tools look for. */
export const WORKSPACE_FILE_NAME = `workspace${STRUCTURIZR_EXTENSION}`;

/**
 * What Open… and the drop zone take: the native file, a Structurizr DSL file and plain text. The
 * MIME type decides during a drag, the extension at the drop (guide §9); `.c4` and `.dsl` files
 * have no MIME type a browser knows.
 */
export const OPENABLE_FILE_TYPES: readonly string[] = [
  NATIVE_EXTENSION,
  STRUCTURIZR_EXTENSION,
  ".txt",
  "text/plain",
];

const FALLBACK_BASE = "workspace";
const MAX_SLUG_LENGTH = 60;

/** The names of what the web app downloads of one workspace. */
export class FileNames {
  readonly #base: string;

  constructor(workspaceName: string) {
    this.#base = FileNames.slugify(workspaceName) || FALLBACK_BASE;
  }

  /** "Größe & Übergabe" → "grosse-ubergabe", "SystemLandscape" → "system-landscape". */
  static slugify(text: string): string {
    return text
      .replace(/ß/g, "ss")
      .normalize("NFKD")
      .replace(/\p{M}+/gu, "")
      .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, MAX_SLUG_LENGTH)
      .replace(/^-+|-+$/g, "");
  }

  /** The whole workspace as the native file, named after it: "bookshop.c4", else "workspace.c4". */
  nativeFileName(): string {
    return `${this.#base}${NATIVE_EXTENSION}`;
  }

  /**
   * A picture shows one view, so its name has the workspace and the view:
   * "bookshop-containers-bookshop.png".
   */
  pictureFileName(viewKey: string, extension: "png" | "svg"): string {
    const parts = [this.#base, FileNames.slugify(viewKey)].filter(Boolean);
    return `${parts.join("-")}.${extension}`;
  }

  /**
   * The name of a download with this ending, as the web app asks for it: the Structurizr DSL export
   * as `workspace.dsl`, a picture after the workspace and its view, the native file after the
   * workspace.
   */
  downloadFileName(viewKey: string, ending: string): string {
    if (ending === STRUCTURIZR_EXTENSION) return WORKSPACE_FILE_NAME;
    if (ending === ".png" || ending === ".svg") {
      return this.pictureFileName(viewKey, ending === ".png" ? "png" : "svg");
    }
    if (ending === NATIVE_EXTENSION) return this.nativeFileName();
    return `${this.#base}${ending}`;
  }
}
