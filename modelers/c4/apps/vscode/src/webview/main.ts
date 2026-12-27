import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
import geistLatin from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?dataurl";
import geistLatinExt from "@fontsource-variable/geist/files/geist-latin-ext-wght-normal.woff2?dataurl";
// The renderer's stylesheet comes with its module, before the shell's, which is last.
import {
  COLORS,
  DELETE_DONE_EVENT,
  EDIT_NOTICE_EVENT,
  EDIT_REFUSED_EVENT,
  LAYOUT_APPLIED_EVENT,
  THEMES,
  VIEW_CHANGED_EVENT,
  c4Menu,
  connectDialogs,
  connectLegend,
  createCollaborativeModeler,
  createShortcutsDialog,
  insetsClearOfBreadcrumb,
  mountInspector,
  type CollaborativeDiagram,
  type DeleteDoneEvent,
  type EditNoticeEvent,
  type EditRefusedEvent,
  type InspectorHandle,
  type LabelEditing,
  type ReadOnly,
  type ViewChangedEvent,
} from "@miragon/c4-renderer";
import "@miragon/modeler-shell/shell.css";
import type { ViewKey } from "@miragon/c4-schema-model";
import type { Bounds, ViewportState } from "@miragon/modeler-shell/core";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type Selection from "diagram-js/lib/features/selection/Selection";
import { INVALID_STATUS_DELAY_MS, openShellDialog, type ShellHandle } from "@miragon/modeler-shell";
import {
  connectDiagramJs,
  shellModule,
  type DiagramJsConnection,
} from "@miragon/modeler-shell/diagram-js";
import { GEIST_UNICODE_RANGES, svgToPng, type GeistFace } from "@miragon/modeler-shell/export";
import {
  ExportedBlob,
  ShellStateStore,
  connectDocumentSync,
  mountVsCodeShell,
  type DocumentSync,
  type TypedMessage,
} from "@miragon/modeler-shell/vscode/webview";
import type { WebviewCommand, WebviewToHost } from "../protocol.js";
import { NO_PARENT_VIEW_MESSAGE, HostNotifications } from "./messages.js";
import { ViewportMemory } from "./state.js";

interface VsCodeApi {
  postMessage(message: WebviewToHost): void;
  getState(): unknown;
  setState(state: unknown): void;
}
declare const acquireVsCodeApi: () => VsCodeApi;

const DIAGRAM_NAME = "C4 diagram";

// An SVG drawn as an image loads no file, and the webview's CSP lets the script fetch none: the
// PNG export gets Geist as data: URLs, the subsets a Latin label needs.
const GEIST: GeistFace[] = [
  { src: geistLatinExt, unicodeRange: GEIST_UNICODE_RANGES.latinExt },
  { src: geistLatin, unicodeRange: GEIST_UNICODE_RANGES.latin },
];

const vscode = acquireVsCodeApi();
const shellState = ShellStateStore.of(vscode);
const storedShell = shellState.read();

/** Where the webview is in its life: torn down, and whether the first import ran. */
class WebviewLife {
  #destroyed = false;
  #imported = false;

  get destroyed(): boolean {
    return this.#destroyed;
  }

  get importedOnce(): boolean {
    return this.#imported;
  }

  destroy(): void {
    this.#destroyed = true;
  }

  imported(): void {
    this.#imported = true;
  }
}

interface WebviewParts {
  readonly host: VsCodeApi;
  /** The viewport the shell's state kept from before a reload, for the first import. */
  readonly storedViewport: ViewportState | undefined;
  readonly modeler: CollaborativeDiagram;
  readonly shell: ShellHandle;
  readonly inspector: InspectorHandle;
  readonly viewport: DiagramJsConnection["viewport"];
  readonly memory: ViewportMemory;
  readonly life: WebviewLife;
}

/**
 * The glue between the host and the mounted canvas. It connects the document sync last, since
 * that posts `ready` at once.
 */
class C4Webview {
  readonly #host: VsCodeApi;
  readonly #storedViewport: ViewportState | undefined;
  readonly #modeler: CollaborativeDiagram;
  readonly #shell: ShellHandle;
  readonly #inspector: InspectorHandle;
  readonly #viewport: DiagramJsConnection["viewport"];
  readonly #memory: ViewportMemory;
  readonly #life: WebviewLife;
  readonly #canvasLock: ReadOnly;
  readonly #registry: ElementRegistry;
  readonly #selection: Selection;
  readonly #labelEditing: LabelEditing;
  readonly #sync: DocumentSync;

  constructor(parts: WebviewParts) {
    this.#host = parts.host;
    this.#storedViewport = parts.storedViewport;
    this.#modeler = parts.modeler;
    this.#shell = parts.shell;
    this.#inspector = parts.inspector;
    this.#viewport = parts.viewport;
    this.#memory = parts.memory;
    this.#life = parts.life;
    const { diagram } = parts.modeler;
    this.#canvasLock = diagram.get<ReadOnly>("readOnly");
    this.#registry = diagram.get<ElementRegistry>("elementRegistry");
    this.#selection = diagram.get<Selection>("selection");
    this.#labelEditing = diagram.get<LabelEditing>("labelEditing");
    this.#followCanvas();
    this.#sync = this.#connectDocumentSync();
  }

  /** Resolves once the first `init` import settled. */
  get ready(): Promise<void> {
    return this.#sync.ready;
  }

  #post(message: WebviewToHost): void {
    this.#host.postMessage(message);
  }

  /** Where `view` was left: in this webview's life (the renderer's memory) or before a reload. */
  #rememberedViewbox(view: ViewKey): Bounds | undefined {
    return this.#modeler.views.viewboxFor(view) ?? this.#memory.placeOf(view)?.viewbox;
  }

  #followCanvas(): void {
    const { diagram } = this.#modeler;
    const life = this.#life;
    // A switch on the canvas (badge, Enter, U, Views…, Go to View) comes back to the place the view
    // was left at, or fits a view seen for the first time; a re-keyed view keeps its place.
    diagram.on<ViewChangedEvent>(VIEW_CHANGED_EVENT, ({ view, previous, cause }) => {
      if (life.destroyed) return;
      this.#memory.switched(previous, view, cause);
      if (cause !== "rekey" && cause !== "host") {
        const remembered = this.#rememberedViewbox(view);
        if (remembered) this.#viewport.restore(remembered);
        else this.#viewport.fit({ animate: false });
      }
      this.#shell.menu.refresh();
    });
    diagram.on("commandStack.changed", () => {
      if (!life.destroyed) this.#shell.menu.refresh();
    });
    diagram.on(LAYOUT_APPLIED_EVENT, () => {
      if (!life.destroyed) this.#viewport.fit();
    });
    // No toasts in the webview (guide §13.5): the host shows them as its notifications. The label
    // editor, the inspector and the dialog forms show their own refusals at the field.
    diagram.on<EditRefusedEvent>(EDIT_REFUSED_EVENT, (event) => {
      if (!life.destroyed) this.#post(HostNotifications.refusalNotification(event));
    });
    diagram.on<DeleteDoneEvent>(DELETE_DONE_EVENT, (event) => {
      const notification = life.destroyed
        ? undefined
        : HostNotifications.deleteDoneNotification(event);
      if (notification) this.#post(notification);
    });
    const notifications = new HostNotifications();
    diagram.on<EditNoticeEvent>(EDIT_NOTICE_EVENT, (event) => {
      if (life.destroyed) return;
      const message =
        event.message === undefined ? notifications.noticeMessage(event.notice) : event.message;
      if (message) this.#post({ type: "info", message });
    });
  }

  // Imports run strictly in order (two quick undos must not finish swapped). Before the first
  // import, or read-only, the canvas does not show the document: `canWrite` holds edits back.
  #connectDocumentSync(): DocumentSync {
    const commands: Readonly<Record<WebviewCommand, () => void>> = {
      fitView: () => this.#viewport.fit(),
      exportPng: () => void this.exportPicture("png"),
      exportSvg: () => void this.exportPicture("svg"),
      parentView: () => void this.#showParentView(),
    };
    const sync = connectDocumentSync({
      api: this.#host,
      importText: (text) => this.#importText(text),
      exportText: () => this.#modeler.exportText(),
      canWrite: () => !this.#shell.isReadOnly(),
      onProblems: (counts) => this.#shell.setProblems(counts),
      commands,
      onMessage: (message) => this.#answerHost(message),
    });
    this.#modeler.onContentChanged(sync.pushEdit);
    return sync;
  }

  #showValid(): void {
    this.#canvasLock.setReadOnly(false);
    this.#inspector.setReadOnly(false);
    this.#shell.setReadOnly(false);
    this.#shell.setStatus(null);
  }

  #showInvalid(): void {
    // Locked at once; the marks and the status box follow after 800ms without a valid import, so
    // typing in the text editor neither flickers nor re-announces the alert (guide §13.5).
    this.#canvasLock.setReadOnly(true);
    this.#inspector.setReadOnly(true);
    this.#shell.setReadOnly(true, { delayMs: INVALID_STATUS_DELAY_MS });
    this.#shell.setStatus(
      { severity: "danger", text: this.#shell.messages.invalidFile(DIAGRAM_NAME) },
      { delayMs: INVALID_STATUS_DELAY_MS },
    );
  }

  /** Canvas ids: a boundary's frame and a relationship stay selected too. */
  #selectedIds(): string[] {
    return this.#selection.get().map((element) => element.id);
  }

  #reselect(ids: readonly string[]): void {
    const again = ids.flatMap((id) => this.#registry.get(id) ?? []);
    const current = this.#selection.get();
    const unchanged =
      again.length === current.length && again.every((element) => current.includes(element));
    if (again.length > 0 && !unchanged) this.#selection.select(again);
  }

  /**
   * Takes the document's text (SPEC 8.2). A text that differs only in formatting or comments is
   * rebased, so the canvas, a drag and a label edit stay. Any other text is imported into the view
   * shown, keeping view, viewbox and selection; the first accepted import returns to the place the
   * webview state remembers. False when the canvas refused the text and shows the file read-only.
   */
  async #importText(text: string): Promise<boolean> {
    if (this.#life.importedOnce && this.#modeler.rebaseText(text)) {
      this.#showValid();
      return true;
    }
    const restoring = !this.#life.importedOnce;
    const shown = restoring ? this.#memory.stored.activeView : this.#modeler.views.active().key;
    const keep = restoring ? undefined : this.#viewport.getViewbox();
    const selected = restoring ? [] : this.#selectedIds();
    try {
      await this.#modeler.importText(text, shown === undefined ? {} : { view: shown });
      this.#life.imported();
      this.#showValid();
      const view = this.#modeler.views.active().key;
      if (restoring) {
        // setState ends the wait for the first fit; restore would not.
        const remembered = this.#memory.placeAtStart(view, this.#storedViewport);
        if (remembered) this.#viewport.setState(remembered);
      } else if (view === shown && keep) {
        this.#viewport.restore(keep);
      } else {
        // The import landed on another view: the one shown is no longer in the file.
        const box = this.#rememberedViewbox(view);
        if (box) this.#viewport.restore(box);
        else this.#viewport.fit({ animate: false });
      }
      this.#reselect(selected);
      this.#viewport.afterImport();
      this.#shell.menu.refresh();
      return true;
    } catch {
      this.#showInvalid();
      return false;
    }
  }

  async exportPicture(format: "png" | "svg"): Promise<void> {
    try {
      const { svg } = this.#modeler.diagram.saveSVG();
      if (format === "svg") {
        this.#post({ type: "export", format, data: svg });
        return;
      }
      let fontFallback = false;
      const png = await svgToPng(svg, {
        background: COLORS.paper,
        fonts: GEIST,
        onFontFallback: () => {
          fontFallback = true;
        },
      });
      this.#post({
        type: "export",
        format,
        data: await new ExportedBlob(png).base64(),
        ...(fontFallback ? { fontFallback } : {}),
      });
    } catch (error) {
      // The shell's rejections are developer text: the console keeps them, the user reads the app's.
      console.error(error);
      this.#post({
        type: "error",
        message:
          format === "png"
            ? "Couldn't export the diagram as PNG. Try again, or export it as SVG."
            : "Couldn't export the diagram as SVG. Try again.",
      });
    }
  }

  /** Go to View… and the Parent View command arrive any time, also before the first import. */
  async #afterImports(): Promise<void> {
    await this.#sync.ready;
    await this.#sync.imported();
  }

  async #showView(key: unknown): Promise<void> {
    if (typeof key !== "string") return;
    await this.#afterImports();
    if (this.#life.destroyed) return;
    if (!this.#modeler.views.open(key, { cause: "user" })) {
      this.#post({ type: "error", message: HostNotifications.viewMissingMessage(key) });
    }
  }

  async #showParentView(): Promise<void> {
    await this.#afterImports();
    if (this.#life.destroyed) return;
    const parent = this.#modeler.views.parent();
    if (parent) this.#modeler.views.open(parent.key, { cause: "user" });
    else this.#post({ type: "info", message: NO_PARENT_VIEW_MESSAGE });
  }

  /**
   * A save keeps the focus where it is, so a label still being typed in has not blurred: it commits
   * as on blur, and the canvas takes the focus the field had.
   */
  #commitLabelDraft(): void {
    if (!this.#labelEditing.openEdit()) return;
    const active = document.activeElement;
    const typing =
      document.hasFocus() &&
      active instanceof HTMLTextAreaElement &&
      active.classList.contains("diagram-label-editor");
    if (this.#labelEditing.complete() && typing) this.#viewport.focus?.();
  }

  /**
   * Before a save (SPEC 8.2), once the queued imports settled, commits a field still being typed
   * in; its `edit` goes out before the answer, so the save waits for it.
   */
  async #respondFlush(id: number): Promise<void> {
    try {
      await this.#sync.imported();
      if (!this.#life.destroyed) {
        this.#inspector.commitDraft();
        this.#commitLabelDraft();
      }
    } catch (error) {
      console.error(error);
    } finally {
      this.#post({ type: "c4.flushed", id });
    }
  }

  #answerHost(message: TypedMessage): void {
    switch (message.type) {
      case "c4.showView":
        void this.#showView(message.key);
        break;
      case "c4.flush":
        if (typeof message.id === "number") void this.#respondFlush(message.id);
        break;
    }
  }
}

const life = new WebviewLife();

// Undo and redo keys stay unbound: VS Code's document history owns them (guide §13.5). The fit
// keeps clear of the breadcrumb, which the shell's insets don't know.
const modeler = createCollaborativeModeler({
  additionalModules: [shellModule],
  undoRedoKeys: false,
  fitOnImport: false,
  freeArea: { insets: () => insetsClearOfBreadcrumb(diagram.container, shell.fitInsets()) },
});
const diagram = modeler.diagram;
diagram.get("canvas");

const app = document.getElementById("app");
if (!app) throw new Error("The webview HTML has no #app root.");

const shell = mountVsCodeShell(app, {
  themes: THEMES,
  canvas: diagram.container,
  messages: { canvas: DIAGRAM_NAME },
  // In VS Code the file is the document: no text export. No shortcuts key either: every key the
  // webview does not need goes on to VS Code (guide §13.5), so the dialog opens from the menu.
  menu: c4Menu({
    modeler,
    exports: {
      png: { onSelect: () => void c4Webview.exportPicture("png") },
      svg: { onSelect: () => void c4Webview.exportPicture("svg") },
    },
    showKeyboardShortcuts: () => shortcutsDialog.open(),
  }),
  // The rows follow the view on the canvas: connectLegend renders them into the body.
  legend: {
    render: () => undefined,
    open: storedShell.legendOpen,
    onToggle: (open) => shellState.write({ legendOpen: open }),
  },
  inspector: { label: "Properties" },
  problems: { onActivate: () => vscode.postMessage({ type: "showProblems" }) },
  emptyHint: { onInsertExample: () => vscode.postMessage({ type: "insertExample" }) },
});
if (!shell.inspector || !shell.legend) throw new Error("The shell mounted no inspector or legend.");

// Before the user can press G or Shift+Delete: the dialogs open on the shell's chrome.
connectDialogs(modeler, { container: shell.root, openDialog: openShellDialog });
const shortcutsDialog = createShortcutsDialog(shell, { host: "ide" });
const inspector = mountInspector(shell.inspector, modeler, {
  onRevealSource: (line) => vscode.postMessage({ type: "c4.revealSource", line }),
});
connectLegend(shell.legend.body, modeler);
// Empty means the model has no element (guide §13.5), not that the view shows nothing.
const connection = connectDiagramJs(
  { ...shell, fitInsets: () => insetsClearOfBreadcrumb(diagram.container, shell.fitInsets()) },
  diagram,
  { modeler, isEmpty: () => modeler.isModelEmpty() },
);
const { viewport } = connection;
shellState.persistView(viewport);
const memory = ViewportMemory.connect(vscode, {
  viewport,
  activeView: () => modeler.views.active().key,
});

diagram.on("diagram.destroy", () => {
  life.destroy();
  memory.stop();
  shortcutsDialog.destroy();
});

const c4Webview = new C4Webview({
  host: vscode,
  storedViewport: storedShell.view,
  modeler,
  shell,
  inspector,
  viewport,
  memory,
  life,
});

/** For the e2e test page: the mounted parts, and `ready` once the first `init` import settled. */
export const webview: {
  readonly shell: ShellHandle;
  readonly modeler: CollaborativeDiagram;
  readonly connection: DiagramJsConnection;
  readonly ready: Promise<void>;
} = Object.freeze({ shell, modeler, connection, ready: c4Webview.ready });
