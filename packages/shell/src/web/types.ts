import type { Bounds, Insets, ProblemSeverity, Theme } from "../core/index.js";
import type { DiagramJsConnection, InjectorLike } from "../diagram-js/index.js";
import type { LegalLineOptions, MenuGroups, ShellHandle, ShellOptions } from "../dom/index.js";
import type { LinkFollowing, ShareLinkCodec } from "./share-link.js";

/**
 * What the web app knows of the notation, a part of `@miragon/modeler-api`'s
 * `NotationDescriptor`, which a format package's `./notation` entry exports: pass it as it is.
 */
export interface WebNotation {
  /** Names the console lines, such as `[event-storming-open]`. */
  readonly id: string;
  /** What one model is called, such as "Event Storming board". */
  readonly name: string;
  /** The suffixes of its files; Cmd/Ctrl+S saves under the first. */
  readonly fileSuffixes: readonly [string, ...string[]];
  readonly themes: readonly Theme[];
  /** "Show example" opens it. */
  readonly exampleText: string;
  /** "New diagram" and a fresh visit open it. */
  newModelText(title: string): string;
  /** The problems after every change, when `problems` is `"live"`. */
  findings(text: string): readonly WebFinding[];
}

/** One thing the notation found in a document, a row of the problems list (guide §5.10). */
export interface WebFinding {
  /** Default `"warning"`. */
  readonly severity?: ProblemSeverity | undefined;
  /** Without the line, which the row shows below it. */
  readonly message: string;
  /** The line of the text, counted from 1. */
  readonly line?: number | undefined;
  /** The text on that line, shown after its number: "Line 12 · Order Placed -> Nowhere". */
  readonly text?: string | undefined;
  /** The diagram element a click on the row selects, while the canvas has it. */
  readonly elementId?: string | undefined;
  /** The place of a finding without a line, shown below it, such as its element's label. */
  readonly location?: string | undefined;
}

/** Opens a document that was read and checked; resolves to what the import found. */
export type WebDocumentLoad = () => Promise<readonly WebFinding[]>;

/**
 * The notation's canvas as the web app drives it: a diagram-js diagram built with the shell's
 * `shellModule`, and the import and export of its documents as text.
 */
export interface WebCanvas {
  /** The diagram's element, which the shell puts into its canvas slot. */
  readonly container: HTMLElement;
  /** The diagram: a renderer's `Modeler` or its injector. */
  readonly diagram: InjectorLike;
  /** Tight around the content; undefined for an empty document. */
  contentBounds(): Bounds | undefined;
  /**
   * The insets the viewport fits the content within, from the chrome's: room for what the canvas
   * draws over its own edge, such as C4's breadcrumb. Default: the chrome's.
   */
  fitInsets?(chromeInsets: Insets): Insets;
  /** Whether the empty-file hint shows; default: `contentBounds()` is undefined. A cheap test. */
  isEmpty?(): boolean;
  /** Whether the document holds nothing worth keeping, so replacing it offers no undo. */
  isBlank(): boolean;
  title(): string | undefined;
  /** Opens the text, on `view` where a link or the store named one (see `shownView`). */
  importText(text: string, view?: string): Promise<readonly WebFinding[]>;
  exportText(): string;
  /** The picture's SVG; the selection is cleared meanwhile. */
  exportSvg(): Promise<string>;
  /**
   * Reads a file without touching the canvas and throws for one that is no document. Default: a
   * picture is refused, any other file is the notation's text.
   */
  readFile?(file: File): Promise<WebDocumentLoad>;
  /** A click on a problem's row; default: select the element and scroll it into view. */
  revealElement?(elementId: string): void;
  /**
   * Whether a problem's row can reveal the element, such as one that `revealElement` shows in
   * another view; default: the canvas has it.
   */
  canRevealElement?(elementId: string): boolean;
  /**
   * The name of a download with this ending (".png", "-transparent@4x.png", a `TextExport`'s
   * suffix); default: the title as a slug, else `fileBase`, and the ending.
   */
  downloadName?(ending: string): string;
  /**
   * Whether Cmd/Ctrl+Z stays with the canvas although it has nothing to undo, such as in a mode
   * that edits nothing: a replaced document is not taken back meanwhile. Default: never.
   */
  keepsUndoKey?(): boolean;
  /**
   * Before Cmd/Ctrl+S saves: an edit the canvas still holds goes into the document, and the focus
   * stays where the canvas leaves it (without it, a text field being typed in is left first).
   */
  commitPendingEdits?(): void;
  /**
   * Whether the app's Cmd/Ctrl+O and Cmd/Ctrl+S run before the canvas's own keys (the capture
   * phase), for a canvas whose label editor keeps every key from the page, as C4's does.
   */
  readonly fileKeysBeforeCanvas?: boolean | undefined;
  /** The start screen shows or goes. */
  showStartScreen?(shown: boolean): void;
  /**
   * For a document of several views (C4's workspace): the view the canvas shows. The link names
   * it after the document (`#mz=…&v=<view>`), the store keeps it, and the previous document of a
   * replacement comes back on it. After the canvas shows another view, it calls
   * `chrome.viewShown()`.
   */
  shownView?(): string | undefined;
  /** Shows a view of the document as it is, for a pasted link to it; false when it has none such. */
  showView?(view: string): boolean;
  /** The diagram goes, with everything the app added to it. */
  destroy(): void;
}

/** What the canvas may read of the chrome before the chrome is mounted. */
export interface WebCanvasChrome {
  /** The shell's fit insets, e.g. a renderer's `freeArea.insets`; zero until the shell mounts. */
  fitInsets(): Insets;
  /** The canvas shows another view (`WebCanvas.shownView`): the menu, link, store and problems follow. */
  viewShown(): void;
  /**
   * The document changed without a command of the canvas's history, as an icon set does that its
   * undo leaves out. The app follows as after an edit: the menu, link, store and problems, and the
   * undo offer of a replaced document goes, which would put the older document over the change.
   * Called beside a command as well, it changes nothing more.
   */
  contentChanged(): void;
}

/** A text file the app downloads: the document's own format or another one. */
export interface TextExport {
  /** The file name's ending, after the title: ".storm", ".json". */
  readonly suffix: string;
  readonly mimeType: string;
  text(): string;
}

/** The pictures of "Export as PNG", "Export as PNG (4×, transparent)" and "Export as SVG". */
export type PictureKind = "png" | "png-transparent" | "svg";

/**
 * Where the app keeps the document between visits, such as `localStorage`. A link still wins at
 * the start; a kept document it displaces comes back with the replacement's undo.
 */
export interface WebDocumentStore {
  /** The document kept from the last visit, undefined for none; throws when it can't be read. */
  read(): string | undefined;
  /** The view kept with it, for a canvas with `shownView`; undefined for none. */
  readView?(): string | undefined;
  /**
   * Keeps the text, or forgets the document (undefined) when it is blank; throws when refused.
   * `change.fromLink` marks the change that opened a link: a store may keep its own document
   * until the linked one is edited. `change.view` is the view the canvas shows, for a canvas with
   * `shownView`.
   */
  write(text: string | undefined, change: WebDocumentChange): void;
}

/** What brought a change of the document to the store. */
export interface WebDocumentChange {
  /** The change opened a link, at the start or pasted into the open tab. */
  readonly fromLink: boolean;
  /** The view the canvas shows, for a canvas with `shownView`. */
  readonly view?: string | undefined;
}

/** How many of the problems an import left are errors, and how many warnings. */
export interface ProblemSeverities {
  readonly errors: number;
  readonly warnings: number;
}

/** Every text the web app shows, by default after the notation's name and `documentNoun`. */
export interface WebModelerTexts {
  /** "Board replaced" */
  readonly replaced: string;
  readonly undo: string;
  readonly linkCopied: string;
  readonly linkNotCopied: string;
  /** The warning after Share copied a link longer than `link.longestHash`; default `linkCopied`. */
  readonly linkCopiedTooLong?: string | undefined;
  /** The link could not be made; default `linkNotCopied`. */
  readonly linkNotCreated: string;
  /** A link cut off when it was copied. */
  readonly brokenLink: string;
  /** A link whose document the canvas refused (`importText` threw). */
  linkNotOpened(error: unknown): string;
  openFailed(fileName: string, error: unknown): string;
  /**
   * The success toast after a file opened without another toast (an undo offer, the problems it
   * found); none without it.
   */
  readonly opened?: ((fileName: string) => string) | undefined;
  exported(fileName: string): string;
  exportedInSystemFont(fileName: string): string;
  pictureNotExported(kind: PictureKind): string;
  /**
   * The info toast while a picture export that takes longer than 300 ms runs, such as "Exporting
   * PNG…"; none for undefined or without it.
   */
  readonly exportingPicture?: ((kind: PictureKind) => string | undefined) | undefined;
  textNotExported(fileName: string): string;
  /**
   * The toast after an import the user started that left problems, pointing at the pill;
   * `severities`, which the app always passes, tells how many of them are errors and warnings.
   */
  importedWithProblems(count: number, pillLabel: string, severities?: ProblemSeverities): string;
  /** The store's document could not be read, or the canvas refused it. */
  readonly storedUnreadable: string;
  /** The store refused a write; shown once until a write succeeds again. */
  readonly storeRefused: string;
}

export interface WebModelerOptions<C extends WebCanvas> {
  notation: WebNotation;
  /**
   * Builds the canvas before the chrome mounts: a modeler's keyboard on `document` must run
   * before the shell's key listener. Its diagram needs the shell's `shellModule`.
   */
  canvas(chrome: WebCanvasChrome): C;
  /** The start screen's card; its title is the app's name in the tab as well. */
  startScreen: {
    readonly title: string;
    readonly text: string;
    /** The address of the official Miragon icon. */
    readonly komet: string;
    readonly dropHint?: string | undefined;
  };
  /** What a document is called in the texts, lower case: "board", "map", "diagram". */
  documentNoun: string;
  /** The title of a new document. */
  newTitle: string;
  /** Further titles that name no document, such as "Untitled board"; `newTitle` is one. */
  placeholderTitles?: readonly string[] | undefined;
  /**
   * The tab's title for the document's title, undefined on the start screen. Default: "<title> ·
   * <startScreen.title>", the start screen's title alone for a placeholder title.
   */
  tabTitle?: ((documentTitle: string | undefined) => string) | undefined;
  /** What the file picker and the drop zone accept: extensions and MIME types (guide §9). */
  fileTypes: readonly string[];
  /**
   * Another tool's files the document can be made from, such as Context Mapper's ".cml": the File
   * group gets "Import…", whose file picker accepts these, and the drop zone takes them beside
   * `fileTypes`. `canvas.readFile` reads both kinds.
   */
  importFileTypes?: readonly string[] | undefined;
  /** A download's name for a document without a title, such as "event-storming-board". */
  fileBase: string;
  /** The ground of "Export as PNG" (guide §10.7). */
  pictureBackground: string;
  legal: LegalLineOptions;
  /** The menu's Model, Export and Help groups, built again after every import and command. */
  menu?: ((app: WebModelerApp<C>) => MenuGroups) | undefined;
  /** What Cmd/Ctrl+S saves; default the notation's text under its first suffix. */
  saveAs?: TextExport | undefined;
  link?:
    | {
        /** Default `DeflateLinkCodec`: `#mz=`, reading `#m=` too. */
        codec?: ShareLinkCodec | undefined;
        /** Default `"every-change"`. */
        following?: LinkFollowing | undefined;
        /** Default 0: the address follows at once. */
        delayMs?: number | undefined;
        /**
         * The longest hash the address carries, for a notation whose links grow long; a longer
         * link leaves the address without a hash, and Share copies it with `linkCopiedTooLong`.
         * Default: no limit.
         */
        longestHash?: number | undefined;
        /**
         * A link that could not be read stays in the address under the start screen, until the
         * first document opens, so the visitor can still copy it; default: the address clears.
         */
        keepsBrokenLink?: boolean | undefined;
        /** Whether Share copies the page's query too, as the address bar holds it; default not. */
        shareWithQuery?: boolean | undefined;
        /**
         * The least time between two writes of an address that follows at once: a burst of
         * changes (a held arrow key) writes its last one after it, since browsers refuse a burst
         * of history writes (WebKit from the 101st within 10 s). Default 0.
         */
        leastIntervalMs?: number | undefined;
        /**
         * The action of the danger toast after the clipboard refused the link, such as "Show link"
         * that shows it to copy by hand; it gets the whole link. Default: none, the toast points
         * at the address bar.
         */
        copyRefusedAction?: { readonly label: string; onSelect(link: string): void } | undefined;
      }
    | undefined;
  store?: WebDocumentStore | undefined;
  /**
   * `"import"` (default): what the last import found; `"import-until-removed"`: the same, each
   * finding until an edit removes the element it is about (an undo brings it back); `"live"`: the
   * notation's findings after every change; `"import-and-live"`: what the last import found (the
   * statements of an imported file it skipped), kept until the next import, then the notation's
   * findings after every change. The toast after an import counts what the import found.
   */
  problems?: "import" | "import-until-removed" | "live" | "import-and-live" | undefined;
  texts?: Partial<WebModelerTexts> | undefined;
  /** The rest of the chrome, passed to `mountShell` as it is. */
  chrome?:
    | Pick<
        ShellOptions,
        "legend" | "inspector" | "emptyHint" | "messages" | "appearance" | "fullScreen"
      >
    | undefined;
}

/** The running app: its chrome, its canvas and what its menu entries call. */
export interface WebModelerApp<C extends WebCanvas = WebCanvas> {
  /** True once the first document is in place. */
  readonly ready: boolean;
  readonly shell: ShellHandle;
  readonly connection: DiagramJsConnection;
  readonly canvas: C;
  /** The chip of Cmd/Ctrl+S, for the menu entry that saves the same file. */
  readonly saveShortcut: string;
  newDiagram(): Promise<void>;
  showExample(): Promise<void>;
  /**
   * Replaces the document with this text, as an opened file does but without a name, such as a
   * copy the modeler kept itself; rejects, keeping the document, when the canvas refuses it.
   */
  openText(text: string): Promise<void>;
  pickFile(): void;
  openFile(file: File): Promise<void>;
  share(): void;
  exportPicture(kind: PictureKind): Promise<void>;
  /** Default: what Cmd/Ctrl+S saves. */
  exportText(format?: TextExport): void;
  destroy(): void;
}
