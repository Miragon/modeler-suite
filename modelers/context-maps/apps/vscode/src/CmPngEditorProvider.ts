import * as vscode from "vscode";
import {
  connectThemeBridge,
  currentAppearance,
  renderWebviewHtml,
} from "@miragon/modeler-shell/vscode/extension";
import { PNG_VIEW_TYPE, type ActivePanels } from "./commands.js";
import { MapDiagnostics } from "./diagnostics.js";
import { MapExporter } from "./exportImage.js";
import {
  NEW_MAP_TEXT,
  WEBVIEW_TITLE,
  exampleInsertedInto,
  problemCounts,
} from "./mapEditorOptions.js";
import { EMBED_KEYWORD, decodeDoc, pngExtractText } from "@miragon/context-maps-schema-model";
import { contextMapsNotation } from "@miragon/context-maps-schema-model/notation";
import type { HostToWebview, WebviewToHost } from "./protocol.js";

/** Generous: a large map on a slow machine must not abort its save; a timeout keeps it dirty. */
const PNG_TIMEOUT_MS = 60_000;

/** A `.cm.png` file: the map's JSON, which the PNG on disk embeds as a tEXt chunk. */
class CmPngDocument implements vscode.CustomDocument {
  #text: string;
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

  /** The map's text after an edit, an undo or a redo; the file is no new one any more. */
  showText(text: string): void {
    this.#text = text;
    this.#isNew = false;
  }

  /** The file as it is on disk again: its dirty state may be seeded anew. */
  revertTo(text: string): void {
    this.showText(text);
    this.#seededDirty = false;
  }

  markSaved(): void {
    this.#isNew = false;
  }

  /** Whether this new file's dirty state still has to be seeded; true once, then false. */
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

/** A document's one webview. */
interface PanelBinding {
  readonly webview: vscode.Webview;
  readonly pending: Map<number, PendingPng>;
  nextId: number;
}

interface RenderedPng {
  readonly base64: string;
  readonly fontFallback: boolean;
}

interface PendingPng {
  resolve: (rendered: RenderedPng) => void;
  reject: (err: Error) => void;
}

/**
 * The binary editor of `*.cm.png`: a CustomDocument with its own dirty, undo, save and backup, in
 * the text editor's webview. A save asks the webview for the PNG, as only a browser has a canvas.
 */
export class CmPngEditorProvider implements vscode.CustomEditorProvider<CmPngDocument> {
  public static readonly viewType = PNG_VIEW_TYPE;

  public static register(
    context: vscode.ExtensionContext,
    panels: ActivePanels,
    diagnostics: vscode.DiagnosticCollection,
  ): vscode.Disposable {
    return vscode.window.registerCustomEditorProvider(
      CmPngEditorProvider.viewType,
      new CmPngEditorProvider(context, panels, diagnostics),
      {
        // A hidden editor must still rasterize its map on save.
        webviewOptions: { retainContextWhenHidden: true },
        supportsMultipleEditorsPerDocument: false,
      },
    );
  }

  private constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly panels: ActivePanels,
    private readonly diagnostics: vscode.DiagnosticCollection,
  ) {}

  private readonly bindings = new Map<CmPngDocument, PanelBinding>();

  private readonly _onDidChange = new vscode.EventEmitter<
    vscode.CustomDocumentEditEvent<CmPngDocument>
  >();
  public readonly onDidChangeCustomDocument = this._onDidChange.event;

  public async openCustomDocument(
    uri: vscode.Uri,
    openContext: vscode.CustomDocumentOpenContext,
    _token: vscode.CancellationToken,
  ): Promise<CmPngDocument> {
    const bytes = await this.readSource(uri, openContext.backupId);
    const { text, isNew } = CmPngEditorProvider.#loadDoc(bytes);
    return new CmPngDocument(uri, text, isNew);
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
    return new Uint8Array();
  }

  public async resolveCustomEditor(
    document: CmPngDocument,
    webviewPanel: vscode.WebviewPanel,
    _token: vscode.CancellationToken,
  ): Promise<void> {
    const webview = webviewPanel.webview;
    CmPngEditorProvider.#setWebviewHtml(webview, this.context.extensionUri);

    const binding: PanelBinding = { webview, pending: new Map(), nextId: 1 };
    this.bindings.set(document, binding);
    const tracking = this.panels.track(webviewPanel, document.uri, { text: false });
    const themeBridge = connectThemeBridge(vscode, webviewPanel, {
      themes: contextMapsNotation.themes,
    });

    const post = (msg: HostToWebview): Thenable<boolean> => webview.postMessage(msg);

    const messageSub = webview.onDidReceiveMessage(async (msg: WebviewToHost) => {
      switch (msg.type) {
        case "ready":
          await post({ type: "init", text: document.text });
          this.publishProblems(document);
          // Dirty at once, so the first save turns the 0-byte placeholder into a PNG.
          if (document.claimDirtySeed()) this.markCreated(document);
          break;
        case "edit":
          this.onWebviewEdit(document, msg.text);
          break;
        case "insertExample": {
          const text = exampleInsertedInto(document.text);
          if (text === undefined) break;
          this.onWebviewEdit(document, text);
          await post({ type: "update", text });
          break;
        }
        case "export":
          await new MapExporter(document.uri).toFile(msg);
          break;
        case "pngResponse":
          this.resolvePng(binding, msg);
          break;
        case "showProblems":
          void vscode.commands.executeCommand("workbench.actions.view.problems");
          break;
        case "error":
          void vscode.window.showErrorMessage(msg.message);
          break;
      }
    });

    webviewPanel.onDidDispose(() => {
      messageSub.dispose();
      tracking.dispose();
      themeBridge.dispose();
      this.diagnostics.delete(document.uri);
      if (this.bindings.get(document) === binding) this.bindings.delete(document);
      // A snapshot: reject() deletes from binding.pending.
      const closeErr = new Error(
        "The Context Maps editor was closed before the PNG could be rendered.",
      );
      for (const p of [...binding.pending.values()]) p.reject(closeErr);
    });
  }

  private publishProblems(document: CmPngDocument): void {
    const findings = contextMapsNotation.findings(document.text);
    this.diagnostics.set(document.uri, MapDiagnostics.atStart(findings));
    void this.bindings.get(document)?.webview.postMessage({
      type: "problems",
      ...problemCounts(findings),
    } satisfies HostToWebview);
  }

  private onWebviewEdit(document: CmPngDocument, text: string): void {
    if (text === document.text) return;
    const before = document.text;
    const after = text;
    document.showText(after);
    this.publishProblems(document);
    // To the current webview: moving the editor to another group replaces it.
    this._onDidChange.fire({
      document,
      label: "Edit diagram",
      undo: () => {
        document.showText(before);
        this.publishProblems(document);
        void this.bindings.get(document)?.webview.postMessage({ type: "update", text: before });
      },
      redo: () => {
        document.showText(after);
        this.publishProblems(document);
        void this.bindings.get(document)?.webview.postMessage({ type: "update", text: after });
      },
    });
  }

  /** A new file's "Create" edit: dirty state only, so its undo and redo change nothing. */
  private markCreated(document: CmPngDocument): void {
    this._onDidChange.fire({
      document,
      label: "Create diagram",
      undo: () => {},
      redo: () => {},
    });
  }

  public async saveCustomDocument(
    document: CmPngDocument,
    cancellation: vscode.CancellationToken,
  ): Promise<void> {
    const fontFallback = await this.writePng(document, document.uri, cancellation);
    document.markSaved();
    if (fontFallback) CmPngEditorProvider.#warnFontFallback(document.uri);
  }

  public async saveCustomDocumentAs(
    document: CmPngDocument,
    destination: vscode.Uri,
    cancellation: vscode.CancellationToken,
  ): Promise<void> {
    if (await this.writePng(document, destination, cancellation))
      CmPngEditorProvider.#warnFontFallback(destination);
  }

  public async backupCustomDocument(
    document: CmPngDocument,
    context: vscode.CustomDocumentBackupContext,
    cancellation: vscode.CancellationToken,
  ): Promise<vscode.CustomDocumentBackup> {
    // VS Code writes no backup into a folder that does not exist yet.
    await vscode.workspace.fs.createDirectory(vscode.Uri.joinPath(context.destination, ".."));
    await this.writePng(document, context.destination, cancellation);
    return {
      id: context.destination.toString(),
      delete: () => {
        void vscode.workspace.fs.delete(context.destination).then(undefined, () => {
          /* already gone */
        });
      },
    };
  }

  public async revertCustomDocument(
    document: CmPngDocument,
    _cancellation: vscode.CancellationToken,
  ): Promise<void> {
    const bytes = await this.readSource(document.uri, undefined);
    const { text } = CmPngEditorProvider.#loadDoc(bytes);
    document.revertTo(text);
    this.publishProblems(document);
    await this.bindings.get(document)?.webview.postMessage({ type: "update", text });
  }

  /** Writes the webview's PNG to `target`; true when its labels are in the system font. */
  private async writePng(
    document: CmPngDocument,
    target: vscode.Uri,
    cancellation: vscode.CancellationToken,
  ): Promise<boolean> {
    const { base64, fontFallback } = await this.requestPng(document, cancellation);
    if (cancellation.isCancellationRequested) return false;
    await vscode.workspace.fs.writeFile(target, new Uint8Array(Buffer.from(base64, "base64")));
    return fontFallback;
  }

  private requestPng(
    document: CmPngDocument,
    cancellation: vscode.CancellationToken,
  ): Promise<RenderedPng> {
    const binding = this.bindings.get(document);
    if (!binding) {
      return Promise.reject(
        new Error("Cannot save this Context Maps diagram: its editor view is not available."),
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
      // A save that overtakes this one cancels it at once; a late response is discarded.
      const cancelSub = cancellation.onCancellationRequested(() => {
        cleanup();
        reject(new vscode.CancellationError());
      });
      binding.pending.set(id, {
        resolve: (rendered) => {
          cleanup();
          resolve(rendered);
        },
        reject: (err) => {
          cleanup();
          reject(err);
        },
      });
      void binding.webview.postMessage({ type: "requestPng", id });
    });
  }

  private resolvePng(
    binding: PanelBinding,
    msg: Extract<WebviewToHost, { type: "pngResponse" }>,
  ): void {
    const pending = binding.pending.get(msg.id);
    if (!pending) return;
    if (msg.error) pending.reject(new Error(msg.error));
    else if (typeof msg.data === "string" && msg.data.length > 0) {
      pending.resolve({ base64: msg.data, fontFallback: msg.fontFallback === true });
    } else pending.reject(new Error("The PNG render returned no data."));
  }

  /** The same document the shell writes for the `.cm` editor: both run one bundle. */
  static #setWebviewHtml(webview: vscode.Webview, extensionUri: vscode.Uri): void {
    const dist = vscode.Uri.joinPath(extensionUri, "dist");
    webview.options = { enableScripts: true, localResourceRoots: [dist] };
    const asset = (file: string): string =>
      webview.asWebviewUri(vscode.Uri.joinPath(dist, file)).toString();
    webview.html = renderWebviewHtml({
      cspSource: webview.cspSource,
      scriptUri: asset("webview.js"),
      styleUris: [asset("webview.css")],
      title: WEBVIEW_TITLE,
      lang: "en",
      appearance: currentAppearance(vscode, { themes: contextMapsNotation.themes }),
    });
  }

  /** The save went through, so the notice names the file; the console reaches no user (guide §9). */
  static #warnFontFallback(target: vscode.Uri): void {
    const fileName = target.path.slice(target.path.lastIndexOf("/") + 1);
    void vscode.window.showWarningMessage(
      `Saved ${fileName} in a system font. Geist couldn't be embedded.`,
    );
  }

  /** A PNG without an embedded map is refused, so a save never overwrites a plain image. */
  static #loadDoc(bytes: Uint8Array): { text: string; isNew: boolean } {
    if (bytes.length === 0) return { text: NEW_MAP_TEXT, isNew: true };
    const embedded = pngExtractText(bytes, EMBED_KEYWORD);
    if (!embedded) {
      throw new Error(
        "This PNG file does not contain an embedded Context Maps diagram. " +
          "Only PNGs exported from the Context Maps editor (with an embedded diagram) can be edited here.",
      );
    }
    return { text: decodeDoc(embedded), isNew: false };
  }
}
