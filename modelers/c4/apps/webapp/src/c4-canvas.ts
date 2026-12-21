import {
  SHORTCUTS_KEY,
  VIEW_CHANGED_EVENT,
  connectDialogs,
  connectLegend,
  createCollaborativeModeler,
  createShortcutsDialog,
  insetsClearOfBreadcrumb,
  mountInspector,
  type C4Engine,
  type CollaborativeDiagram,
  type DocumentStore,
  type InspectorHandle,
  type LabelEditing,
  type ShortcutsDialog,
  type ViewChangedEvent,
} from "@miragon/c4-renderer";
import { parseWorkspace } from "@miragon/c4-dsl";
import type { ViewKey } from "@miragon/c4-schema-model";
import { openShellDialog } from "@miragon/modeler-shell";
import type { Bounds, Insets } from "@miragon/modeler-shell/core";
import { shellModule } from "@miragon/modeler-shell/diagram-js";
import type {
  WebCanvas,
  WebCanvasChrome,
  WebDocumentLoad,
  WebFinding,
  WebModelerApp,
} from "@miragon/modeler-shell/web";
import { CanvasFeedback } from "./canvas-feedback.js";
import { FileNames } from "./files.js";
import { WorkspaceProblems } from "./problems.js";

/** A file the browser could not read as text: no workspace was tried. */
export class UnreadableFileError extends Error {
  constructor(cause: unknown) {
    super("The file could not be read as text.", { cause });
    this.name = "UnreadableFileError";
  }
}

/**
 * The views the user left since the workspace opened. The renderer remembers a view's place by
 * key across imports, but a new workspace opens like the first (guide §5.9): a place remembered
 * in the previous one does not apply.
 */
class LeftViews {
  readonly #keys = new Set<ViewKey>();

  forget(): void {
    this.#keys.clear();
  }

  has(view: ViewKey): boolean {
    return this.#keys.has(view);
  }

  /** The view shown changed from `previous` to `view` for `cause`. */
  switched(previous: ViewKey, view: ViewKey, cause: ViewChangedEvent["cause"]): void {
    if (cause === "rekey") {
      if (this.#keys.delete(previous)) this.#keys.add(view);
    } else if (cause === "removed") this.#keys.delete(previous);
    else this.#keys.add(previous);
  }
}

/** The parts of the chrome the canvas fills once the app runs. */
interface ConnectedApp {
  readonly app: WebModelerApp<C4WebCanvas>;
  readonly inspector: InspectorHandle;
  readonly shortcutsDialog: ShortcutsDialog;
}

/**
 * A C4 workspace on the renderer's collaborative modeler, as the shell's web app drives it: the
 * workspace's views (the link and the autosave name the one shown), the problems of every view,
 * and, once the app runs, the inspector, the legend's rows, the dialogs and the canvas's toasts.
 */
export class C4WebCanvas implements WebCanvas {
  readonly modeler: CollaborativeDiagram;
  /** C4's label editor keeps every key from the page, Cmd/Ctrl+S too. */
  readonly fileKeysBeforeCanvas = true;
  readonly #chrome: WebCanvasChrome;
  readonly #leftViews = new LeftViews();
  #connected: ConnectedApp | undefined;
  #revealable:
    | { readonly state: unknown; readonly view: ViewKey; readonly ids: ReadonlySet<string> }
    | undefined;

  constructor(chrome: WebCanvasChrome) {
    this.#chrome = chrome;
    // The web app keeps the canvas's undo keys (its history crosses views); the shell's viewport
    // fits, so the renderer does not, and the canvas fits or restores on a view switch itself.
    this.modeler = createCollaborativeModeler({
      additionalModules: [shellModule],
      fitOnImport: false,
      freeArea: { insets: () => this.fitInsets(chrome.fitInsets()) },
    });
    this.modeler.diagram.on<ViewChangedEvent>(VIEW_CHANGED_EVENT, (event) =>
      this.#viewChanged(event),
    );
  }

  get container(): HTMLElement {
    return this.modeler.diagram.container;
  }

  get diagram(): CollaborativeDiagram["diagram"] {
    return this.modeler.diagram;
  }

  /**
   * Hands the canvas the running app: the dialogs, the inspector, the legend's rows and the
   * shortcuts dialog go into the shell's slots, and the canvas's own events become toasts.
   */
  connectApp(app: WebModelerApp<C4WebCanvas>): void {
    const { shell } = app;
    if (!shell.inspector || !shell.legend)
      throw new Error("The shell mounted no inspector or legend.");
    connectDialogs(this.modeler, { container: shell.root, openDialog: openShellDialog });
    const shortcutsDialog = createShortcutsDialog(shell, {
      shortcutsKey: SHORTCUTS_KEY,
      fileKeys: true,
    });
    this.modeler.diagram.on("diagram.destroy", () => shortcutsDialog.destroy());
    this.#connected = {
      app,
      inspector: mountInspector(shell.inspector, this.modeler),
      shortcutsDialog,
    };
    connectLegend(shell.legend.body, this.modeler);
    new CanvasFeedback(this.modeler, shell, app.connection.viewport).connect();
  }

  showShortcuts(): void {
    this.#connected?.shortcutsDialog.open();
  }

  contentBounds(): Bounds | undefined {
    return this.modeler.contentBounds();
  }

  /** Clear of the breadcrumb, which the shell's insets don't know. */
  fitInsets(chromeInsets: Insets): Insets {
    return insetsClearOfBreadcrumb(this.modeler.diagram.container, chromeInsets);
  }

  /** The empty-file hint is about the file, not the view (G §13.5). */
  isEmpty(): boolean {
    return this.modeler.isModelEmpty();
  }

  isBlank(): boolean {
    return this.modeler.isModelEmpty();
  }

  title(): string | undefined {
    return this.#workspaceName() || undefined;
  }

  /** Opens the workspace on `view`; refuses a text that is no workspace before it touches the canvas (contract L7). */
  async importText(text: string, view?: string): Promise<readonly WebFinding[]> {
    await this.modeler.importText(text, { view });
    this.#leftViews.forget();
    return this.findingsOf(this.exportText());
  }

  exportText(): string {
    return this.modeler.exportText();
  }

  /** The current view, as the renderer draws it for a picture. */
  exportSvg(): Promise<string> {
    return Promise.resolve(this.modeler.diagram.saveSVG().svg);
  }

  /** Reads the file before the canvas is touched; a text that is no workspace leaves it as it was. */
  async readFile(file: File): Promise<WebDocumentLoad> {
    let text: string;
    try {
      text = await file.text();
    } catch (error) {
      throw new UnreadableFileError(error);
    }
    return () => this.importText(text);
  }

  /** Revealing an element may open another view that shows it (SPEC 8.1). */
  revealElement(elementId: string): void {
    this.modeler.elements.reveal(elementId);
  }

  /** On the canvas, or in a written view that shows it. */
  canRevealElement(elementId: string): boolean {
    return this.#revealableElements().has(elementId);
  }

  downloadName(ending: string): string {
    return new FileNames(this.#workspaceName()).downloadFileName(
      this.modeler.views.active().key,
      ending,
    );
  }

  /**
   * What is still being typed belongs in the file. A blur would commit it too, but leave the
   * focus on `<body>`, where the canvas's keys do nothing: an inspector draft commits and keeps
   * its field, a label commits as on Enter and hands the focus to the canvas.
   */
  commitPendingEdits(): void {
    const connected = this.#connected;
    connected?.inspector.commitDraft();
    const active = this.container.ownerDocument.activeElement;
    const typingLabel =
      active instanceof HTMLTextAreaElement && active.classList.contains("diagram-label-editor");
    if (typingLabel && this.modeler.diagram.get<LabelEditing>("labelEditing").complete()) {
      connected?.app.connection.viewport.focus?.();
    }
  }

  shownView(): ViewKey {
    return this.modeler.views.active().key;
  }

  showView(view: string): boolean {
    return this.modeler.views.open(view, { cause: "user" });
  }

  /**
   * The parser's findings of `text`, for the problems list: the canvas's own parse when it holds
   * that text, as after every change, so the workspace is not read twice.
   */
  findingsOf(text: string): WebFinding[] {
    const { parse } = this.#document().current();
    const diagnostics = parse.text === text ? parse.diagnostics : parseWorkspace(text).diagnostics;
    return new WorkspaceProblems(diagnostics, text).findings();
  }

  destroy(): void {
    this.modeler.destroy();
  }

  #document(): DocumentStore {
    return this.modeler.diagram.get<DocumentStore>("c4Document");
  }

  #workspaceName(): string {
    return this.#document().current().parse.workspace.name.trim();
  }

  /** Built once per document state and view: the problems list asks for every row. */
  #revealableElements(): ReadonlySet<string> {
    const state = this.#document().current();
    const view = this.modeler.views.active().key;
    const cached = this.#revealable;
    if (cached?.state === state && cached.view === view) return cached.ids;
    const ids = new Set(this.modeler.elements.list().map((element) => element.id));
    const engine = this.modeler.diagram.get<C4Engine>("c4Engine");
    for (const entry of this.modeler.views.catalog().list()) {
      if (entry.state !== "written" || !entry.editable) continue;
      const members = engine.members(state.parse.workspace, entry);
      for (const id of members.elements) ids.add(id);
      for (const boundary of members.boundaries) ids.add(boundary.elementId);
    }
    this.#revealable = { state, view, ids };
    return ids;
  }

  /**
   * A re-key is the same view under a new key, and a host's switch brings its own box (SPEC
   * 7.5); any other switch fits, or restores the place a view the user left had.
   */
  #viewChanged({ view, previous, cause }: ViewChangedEvent): void {
    this.#leftViews.switched(previous, view, cause);
    const viewport = this.#connected?.app.connection.viewport;
    if (viewport && cause !== "rekey" && cause !== "host") {
      const remembered = this.#leftViews.has(view)
        ? this.modeler.views.viewboxFor(view)
        : undefined;
      if (remembered) viewport.restore(remembered);
      else viewport.fit({ animate: false });
    }
    this.#chrome.viewShown();
  }
}
