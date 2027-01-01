import {
  commandKeyLabel,
  defaultMessages,
  detectPlatform,
  type Insets,
  type Platform,
} from "../core/index.js";
import {
  connectDiagramJs,
  type DiagramEventListener,
  type DiagramJsConnection,
} from "../diagram-js/index.js";
import { mountShell, type ShellHandle, type ShellOptions } from "../dom/index.js";
import { DiagramParts } from "./diagram.js";
import { DocumentKeeper } from "./document-keeper.js";
import { DocumentDownloads } from "./downloads.js";
import { FilePicker } from "./file-picker.js";
import { WebAppKeys } from "./web-app-keys.js";
import { WebProblems } from "./problems.js";
import { ReplaceUndo } from "./replace-undo.js";
import { ClipboardCopy, DeflateLinkCodec, ShareLink } from "./share-link.js";
import { DefaultWebTexts } from "./texts.js";
import { DocumentTitles, DownloadNames } from "./titles.js";
import type {
  PictureKind,
  TextExport,
  WebCanvas,
  WebDocumentLoad,
  WebFinding,
  WebModelerApp,
  WebModelerOptions,
  WebModelerTexts,
} from "./types.js";

const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

/**
 * A modeler's web app around its canvas (guide §5.2): the shell on the `web` host, documents
 * from the link, a file, "New diagram" and "Show example", each replacing the last with an undo
 * offer, the link in the address, the exports, the problems and the app's own keys.
 */
class WebModeler<C extends WebCanvas> implements WebModelerApp<C> {
  readonly shell: ShellHandle;
  readonly connection: DiagramJsConnection;
  readonly canvas: C;
  readonly saveShortcut: string;
  readonly #options: WebModelerOptions<C>;
  readonly #texts: WebModelerTexts;
  readonly #window: Window;
  readonly #diagram: DiagramParts;
  readonly #titles: DocumentTitles;
  readonly #link: ShareLink;
  readonly #keeper: DocumentKeeper;
  readonly #undo: ReplaceUndo;
  readonly #picker: FilePicker;
  readonly #downloads: DocumentDownloads;
  readonly #keys: WebAppKeys;
  readonly #saveAs: TextExport;
  readonly #problems: WebProblems;
  readonly #onImportDone: DiagramEventListener = () => this.#changed();
  readonly #onCommandStackChanged: DiagramEventListener = (event: { trigger?: string }) =>
    this.#edited(event);
  readonly #onHashChange = (): void => void this.#openPastedLink();
  #ready = false;
  #destroyed = false;
  #openingLink = false;
  #importingStartScreen = false;
  #connected = false;
  /** The store keeps a document the canvas refused at the start, until the next document or edit. */
  #keptHeld = false;

  constructor(root: HTMLElement, options: WebModelerOptions<C>) {
    const { notation } = options;
    const window = root.ownerDocument.defaultView;
    if (!window)
      throw new Error("@miragon/modeler-shell: startWebModeler needs a root in a window");
    this.#options = options;
    this.#window = window;
    this.#texts = new DefaultWebTexts(notation.name, options.documentNoun).with(options.texts);
    this.#titles = new DocumentTitles([options.newTitle, ...(options.placeholderTitles ?? [])]);

    // The diagram first: a modeler's keyboard on document must run before the chrome's key
    // listener, and diagram-js builds its diagram lazily on the first get().
    let mounted: ShellHandle | undefined;
    this.canvas = options.canvas({
      fitInsets: () => mounted?.fitInsets() ?? NO_INSETS,
      viewShown: () => {
        if (this.#connected) this.#changed();
      },
      contentChanged: () => {
        if (this.#connected) this.#edited({});
      },
    });
    this.canvas.diagram.get("canvas");
    this.#diagram = new DiagramParts(this.canvas.diagram);

    const platform = detectPlatform(window.navigator);
    this.saveShortcut = commandKeyLabel("S", platform, defaultMessages.keyNames);
    this.#picker = new FilePicker(root.ownerDocument, options.fileTypes, (file) => {
      void this.openFile(file);
    });
    this.shell = mounted = mountShell(root, this.#shellOptions(platform));
    const isEmpty = this.canvas.isEmpty?.bind(this.canvas);
    const canvasInsets = this.canvas.fitInsets?.bind(this.canvas);
    const fitted = canvasInsets
      ? { ...this.shell, fitInsets: () => canvasInsets(this.shell.fitInsets()) }
      : this.shell;
    this.connection = connectDiagramJs(fitted, this.canvas.diagram, {
      contentBounds: () => this.canvas.contentBounds(),
      ...(isEmpty ? { isEmpty } : {}),
    });

    this.#problems = new WebProblems({
      shell: this.shell,
      canvas: this.canvas,
      diagram: this.#diagram,
      texts: this.#texts,
      options,
    });
    this.#undo = new ReplaceUndo((request) => this.shell.toast(request), this.#texts);
    this.#link = new ShareLink(window, {
      codec: options.link?.codec ?? new DeflateLinkCodec(),
      following: options.link?.following ?? "every-change",
      delayMs: options.link?.delayMs ?? 0,
      longestHash: options.link?.longestHash,
      shareWithQuery: options.link?.shareWithQuery,
      leastIntervalMs: options.link?.leastIntervalMs,
    });
    this.#keeper = new DocumentKeeper(options.store, () =>
      this.shell.toast({ status: "warning", text: this.#texts.storeRefused }),
    );
    this.#saveAs = options.saveAs ?? {
      suffix: notation.fileSuffixes[0],
      mimeType: "text/plain;charset=utf-8",
      text: () => this.canvas.exportText(),
    };
    this.#downloads = new DocumentDownloads({
      document: root.ownerDocument,
      canvas: this.canvas,
      diagram: this.#diagram,
      names: new DownloadNames(this.#titles, options.fileBase),
      texts: this.#texts,
      toast: (request) => this.shell.toast(request),
      pictureBackground: options.pictureBackground,
      notationId: notation.id,
    });
    this.#keys = new WebAppKeys(window, {
      open: () => this.pickFile(),
      save: () => this.#save(),
      replacement: this.#undo,
      canvasCanUndo: () => this.#diagram.canUndo() || this.canvas.keepsUndoKey?.() === true,
      startScreenShown: () => this.shell.isEmptyStateShown(),
      saveCommitsTyping: this.canvas.commitPendingEdits !== undefined,
      fileKeysBeforeCanvas: this.canvas.fileKeysBeforeCanvas,
    });
    this.#refreshMenu();
    this.#diagram.on("import.done", this.#onImportDone);
    this.#diagram.on("commandStack.changed", this.#onCommandStackChanged);
    window.addEventListener("hashchange", this.#onHashChange);
    this.#connected = true;
  }

  /** The chrome of the web app: its File group, primary action, problems, start screen and drop zone. */
  #shellOptions(platform: Platform): ShellOptions {
    const { notation, importFileTypes } = this.#options;
    const options = this.#options;
    return {
      ...options.chrome,
      host: "web",
      canvas: this.canvas.container,
      lang: "en",
      platform,
      themes: notation.themes,
      messages: { canvas: notation.name, ...options.chrome?.messages },
      primary: { onSelect: () => this.share() },
      legal: options.legal,
      file: {
        newDiagram: { onSelect: () => void this.newDiagram() },
        open: {
          onSelect: () => this.pickFile(),
          shortcut: commandKeyLabel("O", platform, defaultMessages.keyNames),
        },
        showExample: { onSelect: () => void this.showExample() },
        ...(importFileTypes === undefined
          ? {}
          : { import: { onSelect: () => this.#picker.open(importFileTypes) } }),
      },
      problems: { onSelectItem: (item) => this.#reveal(item.elementId) },
      emptyState: {
        ...options.startScreen,
        onNewDiagram: () => void this.newDiagram(),
        onShowExample: () => void this.showExample(),
      },
      dropZone: {
        accept: [...options.fileTypes, ...(importFileTypes ?? [])],
        onDrop: ([file]) => {
          if (file) void this.openFile(file);
        },
      },
    };
  }

  get ready(): boolean {
    return this.#ready;
  }

  /**
   * The link's document, else the one the store kept, else the start screen on an empty one. A
   * link or a kept document the canvas refuses leaves the next of them; a refused kept one stays
   * in the store until the next document or edit.
   */
  async start(): Promise<void> {
    const linkHoldsDocument = this.#link.holdsDocument();
    const linked = await this.#link.read();
    const linkedView = this.#link.readView();
    const kept = this.#keeper.read();
    const keptText = kept.kind === "kept" ? kept.text : undefined;
    const keptView = kept.kind === "kept" ? kept.view : undefined;
    let shown = false;
    let keptRefused = false;
    if (linked !== null && keptText === linked) {
      // A reload: the kept document on the link's view, restored without the problems toast.
      shown = await this.#restoreAtStart(this.#textLoad(linked, linkedView));
      keptRefused = !shown;
    } else {
      if (keptText !== undefined) {
        shown = await this.#restoreAtStart(this.#textLoad(keptText, keptView));
        keptRefused = !shown;
      }
      if (linked !== null && (await this.#openLinkAtStart(linked, linkedView, shown))) {
        shown = true;
      }
    }
    if (!shown) {
      this.#keptHeld = keptRefused;
      this.#importingStartScreen = true;
      try {
        await this.canvas.importText(this.#options.notation.newModelText(this.#options.newTitle));
      } finally {
        this.#importingStartScreen = false;
      }
      // An empty document at 100 %.
      this.connection.viewport.afterImport();
      this.#showStartScreen(true);
      this.#updateTitle();
      if (keptRefused) this.shell.toast({ status: "danger", text: this.#texts.storedUnreadable });
    }
    if (linkHoldsDocument && linked === null) {
      this.shell.toast({ status: "danger", text: this.#texts.brokenLink });
    }
    if (kept.kind === "unreadable") {
      this.shell.toast({ status: "warning", text: this.#texts.storedUnreadable });
    }
    this.#ready = true;
  }

  async newDiagram(): Promise<void> {
    await this.#replace(
      this.#textLoad(this.#options.notation.newModelText(this.#options.newTitle)),
    );
  }

  async showExample(): Promise<void> {
    await this.#replace(this.#textLoad(this.#options.notation.exampleText));
  }

  async openText(text: string): Promise<void> {
    await this.#replace(this.#textLoad(text));
  }

  pickFile(): void {
    this.#picker.open();
  }

  async openFile(file: File): Promise<void> {
    let told: boolean;
    try {
      told = await this.#replace(await this.#read(file));
    } catch (error) {
      console.error(`[${this.#options.notation.id}-open]`, error);
      this.shell.toast({ status: "danger", text: this.#texts.openFailed(file.name, error) });
      return;
    }
    const opened = this.#texts.opened;
    if (!told && opened) this.shell.toast({ status: "success", text: opened(file.name) });
  }

  /**
   * Copies the link inside the click (Safari keeps the gesture only there), shows it in the URL.
   * A refused copy points at the address bar, or offers the link with `link.copyRefusedAction`.
   */
  share(): void {
    const text = this.canvas.exportText();
    const view = this.canvas.shownView?.();
    const url = this.#link.url(text, view);
    const copied = new ClipboardCopy(this.#window.navigator).copyTextWhenReady(url).then(
      () => true,
      (error: unknown) => {
        console.error(`[${this.#options.notation.id}-share]`, error);
        return false;
      },
    );
    void (async () => {
      let link: string;
      let inAddress: boolean;
      try {
        link = await url;
        inAddress = await this.#link.write(text, view);
      } catch (error) {
        console.error(`[${this.#options.notation.id}-share]`, error);
        this.shell.toast({ status: "danger", text: this.#texts.linkNotCreated });
        return;
      }
      if (await copied) {
        const { linkCopied, linkCopiedTooLong } = this.#texts;
        this.shell.toast(
          inAddress || linkCopiedTooLong === undefined
            ? { status: "success", text: linkCopied }
            : { status: "warning", text: linkCopiedTooLong },
        );
        return;
      }
      const action = this.#options.link?.copyRefusedAction;
      this.shell.toast({
        status: "danger",
        text: this.#texts.linkNotCopied,
        ...(action
          ? { action: { label: action.label, onSelect: () => action.onSelect(link) } }
          : {}),
      });
    })();
  }

  exportPicture(kind: PictureKind): Promise<void> {
    return this.#downloads.picture(kind);
  }

  exportText(format: TextExport = this.#saveAs): void {
    this.#downloads.text(format);
  }

  destroy(): void {
    if (this.#destroyed) return;
    this.#destroyed = true;
    this.#keys.detach();
    this.#window.removeEventListener("hashchange", this.#onHashChange);
    this.#link.stop();
    this.#picker.remove();
    this.#diagram.off("import.done", this.#onImportDone);
    this.#diagram.off("commandStack.changed", this.#onCommandStackChanged);
    this.connection.destroy();
    this.canvas.destroy();
    this.shell.destroy();
  }

  #textLoad(text: string, view?: string): WebDocumentLoad {
    return () => this.canvas.importText(text, view);
  }

  async #read(file: File): Promise<WebDocumentLoad> {
    if (this.canvas.readFile) return this.canvas.readFile(file);
    if (WebModeler.#isPicture(file))
      throw new Error(`A picture holds no ${this.#options.documentNoun}.`);
    return this.#textLoad(await file.text());
  }

  #save(): void {
    this.canvas.commitPendingEdits?.();
    this.exportText();
  }

  #reveal(elementId: string | undefined): void {
    if (elementId === undefined) return;
    if (this.canvas.revealElement) this.canvas.revealElement(elementId);
    else this.#diagram.reveal(elementId);
  }

  #showStartScreen(shown: boolean): void {
    this.shell.setEmptyState(shown);
    this.canvas.showStartScreen?.(shown);
  }

  /** The document's title in the tab (guide §5.4: the web app's title names the file), else the app. */
  #updateTitle(): void {
    const documentTitle = this.shell.isEmptyStateShown() ? undefined : this.canvas.title();
    this.#window.document.title = this.#options.tabTitle
      ? this.#options.tabTitle(documentTitle)
      : this.#defaultTabTitle(documentTitle);
  }

  #defaultTabTitle(documentTitle: string | undefined): string {
    const appName = this.#options.startScreen.title;
    const title = this.#titles.name(documentTitle);
    return title === undefined ? appName : `${title} · ${appName}`;
  }

  #refreshMenu(): void {
    if (this.#options.menu) this.shell.menu.setGroups(this.#options.menu(this));
  }

  /** Resolves to whether a toast pointed at the problems it found. */
  async #openDocument(load: WebDocumentLoad, announce: boolean): Promise<boolean> {
    this.#keptHeld = false;
    const { viewport } = this.connection;
    viewport.newDocument();
    let findings: readonly WebFinding[];
    try {
      findings = await load();
    } finally {
      viewport.afterImport();
    }
    this.#showStartScreen(false);
    this.#updateTitle();
    return this.#problems.imported(findings, announce);
  }

  /**
   * Opens a document, or keeps the current one as it was when the import throws. A canvas may
   * refuse a document before it touches anything, which keeps its history too; an import that
   * stopped half-way leaves a mix of both, so the previous text goes back in.
   */
  async #openDocumentOrKeep(load: WebDocumentLoad): Promise<boolean> {
    const text = this.canvas.exportText();
    const view = this.connection.viewport.getState();
    const identity = this.#diagram.identity();
    try {
      return await this.#openDocument(load, true);
    } catch (error) {
      const now = this.#diagram.identity();
      const touched =
        now.length !== identity.length || now.some((item, index) => item !== identity[index]);
      if (touched) await this.canvas.importText(text);
      if (view) this.connection.viewport.setState(view);
      throw error;
    }
  }

  /**
   * Every replacement keeps the previous document as text and offers it back, with what its
   * import found where the app keeps that (`problems: "import-and-live"`). Resolves to whether a
   * toast told about the replacement: the undo offer, or the problems it found.
   */
  async #replace(load: WebDocumentLoad): Promise<boolean> {
    const previous = this.canvas.isBlank() ? undefined : this.canvas.exportText();
    const previousView = this.canvas.shownView?.();
    const previousFindings = this.#problems.keptImportFindings();
    const reportedProblems = await this.#openDocumentOrKeep(load);
    this.#undo.withdraw();
    if (previous === undefined || previous === this.canvas.exportText()) return reportedProblems;
    const restore: WebDocumentLoad =
      previousFindings !== undefined
        ? async () => {
            await this.canvas.importText(previous, previousView);
            return previousFindings;
          }
        : this.#textLoad(previous, previousView);
    this.#undo.offer(() => void this.#openDocument(restore, false));
    return true;
  }

  /** The kept document, without a toast; false when the canvas refused it. */
  async #restoreAtStart(load: WebDocumentLoad): Promise<boolean> {
    try {
      await this.#openDocument(load, false);
      return true;
    } catch (error) {
      console.error(`[${this.#options.notation.id}-open]`, error);
      return false;
    }
  }

  /**
   * The link's document, replacing the kept one shown (`replacing`); false, with a toast, when the
   * canvas refused it.
   */
  async #openLinkAtStart(
    text: string,
    view: string | undefined,
    replacing: boolean,
  ): Promise<boolean> {
    try {
      if (replacing) {
        await this.#openLinked(text, view);
        return true;
      }
      this.#openingLink = true;
      try {
        await this.#openDocument(this.#textLoad(text, view), true);
      } finally {
        this.#openingLink = false;
      }
      return true;
    } catch (error) {
      this.#refuseLink(error);
      return false;
    }
  }

  #refuseLink(error: unknown): void {
    console.error(`[${this.#options.notation.id}-open]`, error);
    this.shell.toast({ status: "danger", text: this.#texts.linkNotOpened(error) });
  }

  async #openLinked(text: string, view: string | undefined): Promise<void> {
    this.#openingLink = true;
    try {
      await this.#replace(this.#textLoad(text, view));
    } finally {
      this.#openingLink = false;
    }
  }

  /** A link pasted into the open tab: the app's own writes fire no hashchange. */
  async #openPastedLink(): Promise<void> {
    const text = await this.#link.read();
    if (text === null) {
      if (this.#link.holdsDocument()) {
        this.shell.toast({ status: "danger", text: this.#texts.brokenLink });
      }
      return;
    }
    const view = this.#link.readView();
    if (text !== this.canvas.exportText()) {
      try {
        await this.#openLinked(text, view);
      } catch (error) {
        this.#refuseLink(error);
      }
      return;
    }
    // The same document: a view the link names opens; otherwise the canvas's link comes back.
    if (!this.canvas.shownView) return;
    if (view === undefined || !this.canvas.showView?.(view)) this.#changed();
  }

  #edited(event: { trigger?: string }): void {
    if (event.trigger !== "clear") {
      this.#keptHeld = false;
      // The first edit is a start as well; and an edit makes an open undo offer stale.
      this.#showStartScreen(false);
      this.#undo.withdraw();
      this.#problems.edited();
    }
    this.#updateTitle();
    this.#changed();
  }

  #changed(): void {
    // A menu entry may come and go with the document, and its checked state is undoable.
    this.#refreshMenu();
    const blankOrText = (): string | undefined =>
      this.canvas.isBlank() ? undefined : this.canvas.exportText();
    const shownView = this.canvas.shownView?.bind(this.canvas);
    const keepsBrokenLink = this.#importingStartScreen && this.#options.link?.keepsBrokenLink;
    if (!keepsBrokenLink)
      this.#link.follow(blankOrText, { fromLink: this.#openingLink }, shownView);
    if (!this.#keptHeld) this.#keeper.keep(blankOrText, { fromLink: this.#openingLink }, shownView);
    this.#problems.changed();
  }

  static #isPicture(file: File): boolean {
    const name = file.name.toLowerCase();
    return name.endsWith(".png") || name.endsWith(".svg") || file.type.startsWith("image/");
  }
}

/**
 * Starts a modeler's web app in `root` (index.html's `#app`): builds the canvas, mounts the shell
 * on the `web` host around it and opens the first document. Resolves once it is in place.
 */
export async function startWebModeler<C extends WebCanvas>(
  root: HTMLElement,
  options: WebModelerOptions<C>,
): Promise<WebModelerApp<C>> {
  const app = new WebModeler(root, options);
  await app.start();
  return app;
}
