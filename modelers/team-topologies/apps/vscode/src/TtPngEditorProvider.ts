import * as vscode from "vscode";
import { PNG_VIEW_TYPE } from "./commands.js";
import type { TopologyDiagnosticsLike } from "./diagnostics.js";
import { EMPTY_DIAGRAM } from "./diagramEditorOptions.js";
import type { DiagramPanels } from "./diagramPanels.js";
import { teamTopologiesNotation } from "@miragon/team-topologies-schema-model/notation";
import { ImageExport } from "./exportImage.js";
import { EMBED_KEYWORD, decodeDoc, pngExtractText } from "@miragon/team-topologies-schema-model";
import type { HostToWebview, WebviewToHost } from "./protocol.js";

/** The warning of a PNG whose labels came out in the system sans (the webview says so). */
const FONT_FALLBACK_SAVED = "Saved the PNG in a system font. Geist couldn't be embedded.";

/** Long enough for a large diagram on a slow machine; a timeout leaves the document dirty. */
const PNG_TIMEOUT_MS = 60_000;

/** A `.tt.png`/`.ttm.png` file: the JSON text, written as a PNG that embeds it in a tEXt chunk. */
class TtPngDocument implements vscode.CustomDocument {
  #text: string;
  /** Started as an empty file: dirty once on the first `ready`, so the first save writes a PNG. */
  #isNew: boolean;
  #seededDirty = false;

  private readonly _onDidDispose = new vscode.EventEmitter<void>();
  readonly onDidDispose = this._onDidDispose.event;

  constructor(
    readonly uri: vscode.Uri,
    text: string,
    isNew: boolean,
  ) {
    this.#text = text;
    this.#isNew = isNew;
  }

  get text(): string {
    return this.#text;
  }

  edit(text: string): void {
    this.#text = text;
    this.#isNew = false;
  }

  restore(text: string): void {
    this.#text = text;
  }

  markSaved(): void {
    this.#isNew = false;
  }

  revertTo(text: string): void {
    this.#text = text;
    this.#isNew = false;
    this.#seededDirty = false;
  }

  /** Once for an empty file, not again on a webview reload. */
  claimDirtySeed(): boolean {
    if (!this.#isNew || this.#seededDirty) return false;
    this.#seededDirty = true;
    return true;
  }

  dispose(): void {
    this._onDidDispose.fire();
    this._onDidDispose.dispose();
  }
}

/** The one webview of a document (`supportsMultipleEditorsPerDocument: false`). */
interface PanelBinding {
  readonly webview: vscode.Webview;
  readonly pending: Map<number, PendingPng>;
  nextId: number;
  problemsShown: boolean;
}

interface RenderedPng {
  readonly base64: string;
  readonly fontFallback: boolean;
}

interface PendingPng {
  resolve: (png: RenderedPng) => void;
  reject: (err: Error) => void;
}

/**
 * The editor of `*.tt.png` / `*.ttm.png`: a binary file, so it keeps its own dirty state, undo, save
 * and backup. It renders in the text editor's webview and asks it for the PNG on save
 * (`requestPng`), since only the browser has a canvas.
 */
export class TtPngEditorProvider implements vscode.CustomEditorProvider<TtPngDocument> {
  public static readonly viewType = PNG_VIEW_TYPE;

  public static register(
    panels: DiagramPanels,
    diagnostics: TopologyDiagnosticsLike,
  ): vscode.Disposable {
    return vscode.window.registerCustomEditorProvider(
      TtPngEditorProvider.viewType,
      new TtPngEditorProvider(panels, diagnostics),
      {
        // A save rasterizes the diagram, also behind a hidden tab.
        webviewOptions: { retainContextWhenHidden: true },
        supportsMultipleEditorsPerDocument: false,
      },
    );
  }

  private constructor(
    private readonly panels: DiagramPanels,
    private readonly diagnostics: TopologyDiagnosticsLike,
  ) {}

  private readonly bindings = new Map<TtPngDocument, PanelBinding>();

  private readonly _onDidChange = new vscode.EventEmitter<
    vscode.CustomDocumentEditEvent<TtPngDocument>
  >();
  public readonly onDidChangeCustomDocument = this._onDidChange.event;

  public async openCustomDocument(
    uri: vscode.Uri,
    openContext: vscode.CustomDocumentOpenContext,
    _token: vscode.CancellationToken,
  ): Promise<TtPngDocument> {
    const bytes = await this.readSource(uri, openContext.backupId);
    const { text, isNew } = TtPngEditorProvider.loadDoc(bytes);
    return new TtPngDocument(uri, text, isNew);
  }

  private async readSource(uri: vscode.Uri, backupId: string | undefined): Promise<Uint8Array> {
    const candidates = backupId ? [vscode.Uri.parse(backupId), uri] : [uri];
    for (const candidate of candidates) {
      try {
        return await vscode.workspace.fs.readFile(candidate);
      } catch {
        /* try the next source */
      }
    }
    return new Uint8Array(); // does not exist (yet) -> treat as empty/new diagram
  }

  public async resolveCustomEditor(
    document: TtPngDocument,
    webviewPanel: vscode.WebviewPanel,
    _token: vscode.CancellationToken,
  ): Promise<void> {
    const webview = webviewPanel.webview;
    this.panels.show(webviewPanel);

    const binding: PanelBinding = { webview, pending: new Map(), nextId: 1, problemsShown: false };
    this.bindings.set(document, binding);

    const post = (msg: HostToWebview): Thenable<boolean> => webview.postMessage(msg);

    const messageSub = webview.onDidReceiveMessage(async (msg: WebviewToHost) => {
      switch (msg.type) {
        case "ready":
          await post({ type: "init", text: document.text });
          binding.problemsShown = true;
          this.refreshDiagnostics(document);
          if (document.claimDirtySeed()) this.markCreated(document);
          break;
        case "edit":
          this.onWebviewEdit(document, msg.text);
          break;
        case "insertExample": {
          const text = teamTopologiesNotation.withExampleInserted(document.text);
          if (text === document.text) break;
          // One edit, one undo step; the webview imports it like an undo would bring it back.
          this.onWebviewEdit(document, text);
          await post({ type: "update", text });
          break;
        }
        case "showProblems":
          void vscode.commands.executeCommand("workbench.actions.view.problems");
          break;
        case "export":
          await new ImageExport(document.uri).save(msg);
          break;
        case "pngResponse":
          this.resolvePng(binding, msg);
          break;
        case "error":
          void vscode.window.showErrorMessage(msg.message);
          break;
      }
    });

    webviewPanel.onDidDispose(() => {
      messageSub.dispose();
      this.diagnostics.clear(TtPngEditorProvider.embedded(document));
      if (this.bindings.get(document) === binding) this.bindings.delete(document);
      // A snapshot: reject() deletes from binding.pending.
      const closeErr = new Error(
        "The Team Topologies editor was closed before the PNG could be rendered.",
      );
      for (const p of [...binding.pending.values()]) p.reject(closeErr);
    });
  }

  /** The Problems view and the pill show the problems of the embedded document. */
  private refreshDiagnostics(document: TtPngDocument): void {
    const counts = this.diagnostics.refresh(TtPngEditorProvider.embedded(document));
    const binding = this.bindings.get(document);
    if (binding?.problemsShown) {
      void binding.webview.postMessage({ type: "problems", ...counts } satisfies HostToWebview);
    }
  }

  private static embedded(document: TtPngDocument) {
    return { uri: document.uri, getText: () => document.text };
  }

  private onWebviewEdit(document: TtPngDocument, text: string): void {
    if (text === document.text) return;
    const before = document.text;
    const after = text;
    document.edit(after);
    this.refreshDiagnostics(document);
    // Undo and redo post to the current webview: moving the editor to another group replaces it.
    this._onDidChange.fire({
      document,
      label: "Edit diagram",
      undo: () => {
        document.restore(before);
        this.refreshDiagnostics(document);
        void this.bindings.get(document)?.webview.postMessage({ type: "update", text: before });
      },
      redo: () => {
        document.restore(after);
        this.refreshDiagnostics(document);
        void this.bindings.get(document)?.webview.postMessage({ type: "update", text: after });
      },
    });
  }

  /** An edit without content for a new, empty file: it only makes the document dirty. */
  private markCreated(document: TtPngDocument): void {
    this._onDidChange.fire({
      document,
      label: "Create diagram",
      undo: () => {},
      redo: () => {},
    });
  }

  public async saveCustomDocument(
    document: TtPngDocument,
    cancellation: vscode.CancellationToken,
  ): Promise<void> {
    const fontFallback = await this.writePng(document, document.uri, cancellation, {
      includeDraft: true,
    });
    document.markSaved();
    if (fontFallback) TtPngEditorProvider.warnFontFallback();
  }

  public async saveCustomDocumentAs(
    document: TtPngDocument,
    destination: vscode.Uri,
    cancellation: vscode.CancellationToken,
  ): Promise<void> {
    const fontFallback = await this.writePng(document, destination, cancellation, {
      includeDraft: true,
    });
    if (fontFallback) TtPngEditorProvider.warnFontFallback();
  }

  public async backupCustomDocument(
    document: TtPngDocument,
    context: vscode.CustomDocumentBackupContext,
    cancellation: vscode.CancellationToken,
  ): Promise<vscode.CustomDocumentBackup> {
    // VS Code writes no file into a folder that does not exist yet.
    await vscode.workspace.fs.createDirectory(vscode.Uri.joinPath(context.destination, ".."));
    // A backup runs on its own timer and must not commit a field the user is still typing in.
    await this.writePng(document, context.destination, cancellation, { includeDraft: false });
    return {
      id: context.destination.toString(),
      delete: () => {
        void vscode.workspace.fs.delete(context.destination).then(undefined, () => {
          /* backup may already be gone -> ignore */
        });
      },
    };
  }

  public async revertCustomDocument(
    document: TtPngDocument,
    _cancellation: vscode.CancellationToken,
  ): Promise<void> {
    const bytes = await this.readSource(document.uri, undefined);
    const { text } = TtPngEditorProvider.loadDoc(bytes);
    document.revertTo(text);
    this.refreshDiagnostics(document);
    await this.bindings.get(document)?.webview.postMessage({ type: "update", text });
  }

  private async writePng(
    document: TtPngDocument,
    target: vscode.Uri,
    cancellation: vscode.CancellationToken,
    { includeDraft }: { includeDraft: boolean },
  ): Promise<boolean> {
    const { base64, fontFallback } = await this.requestPng(document, cancellation, includeDraft);
    if (cancellation.isCancellationRequested) return false;
    await vscode.workspace.fs.writeFile(target, new Uint8Array(Buffer.from(base64, "base64")));
    return fontFallback;
  }

  private requestPng(
    document: TtPngDocument,
    cancellation: vscode.CancellationToken,
    includeDraft: boolean,
  ): Promise<RenderedPng> {
    const binding = this.bindings.get(document);
    if (!binding) {
      return Promise.reject(
        new Error("Cannot save this Team Topologies diagram: its editor view is not available."),
      );
    }
    if (cancellation.isCancellationRequested) {
      return Promise.reject(new vscode.CancellationError());
    }
    const id = binding.nextId++;
    return new Promise<RenderedPng>((resolve, reject) => {
      const cleanup = (): void => {
        binding.pending.delete(id);
        clearTimeout(timer);
        cancelSub.dispose();
      };
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error("Timed out while rendering the PNG."));
      }, PNG_TIMEOUT_MS);
      // A save that overtakes this one cancels it at once; a late response is then discarded.
      const cancelSub = cancellation.onCancellationRequested(() => {
        cleanup();
        reject(new vscode.CancellationError());
      });
      binding.pending.set(id, {
        resolve: (png) => {
          cleanup();
          resolve(png);
        },
        reject: (err) => {
          cleanup();
          reject(err);
        },
      });
      void binding.webview.postMessage({ type: "requestPng", id, includeDraft });
    });
  }

  private resolvePng(
    binding: PanelBinding,
    msg: Extract<WebviewToHost, { type: "pngResponse" }>,
  ): void {
    const pending = binding.pending.get(msg.id);
    if (!pending) return; // unknown/too-late id (timeout/cancellation/dispose already cleaned up)
    if (msg.error) pending.reject(new Error(msg.error));
    else if (typeof msg.data === "string" && msg.data.length > 0) {
      pending.resolve({ base64: msg.data, fontFallback: msg.fontFallback === true });
    } else pending.reject(new Error("The PNG render returned no data."));
  }

  /** The file is written when this runs, so "Saved" is true; the console reaches no user (guide §9). */
  private static warnFontFallback(): void {
    void vscode.window.showWarningMessage(FONT_FALLBACK_SAVED);
  }

  /** An empty file is a new diagram; a PNG without a diagram throws, so a save never overwrites it. */
  private static loadDoc(bytes: Uint8Array): { text: string; isNew: boolean } {
    if (bytes.length === 0) return { text: EMPTY_DIAGRAM, isNew: true };
    const embedded = pngExtractText(bytes, EMBED_KEYWORD);
    if (!embedded) {
      throw new Error(
        "This PNG file does not contain an embedded Team Topologies diagram. " +
          "Only PNGs exported from the Team Topologies editor (with an embedded diagram) can be edited here.",
      );
    }
    return { text: decodeDoc(embedded), isNew: false };
  }
}
