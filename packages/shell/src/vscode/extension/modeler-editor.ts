import type { Theme } from "../../core/index.js";
import {
  PRESENCE_PUBLISH_MESSAGE_TYPE,
  isTypedMessage,
  type DocumentHostMessage,
  type ProblemCounts,
  type TypedMessage,
} from "../protocol.js";
import { createDocumentWriter, type DocumentWriter } from "./document-writer.js";
import { renderWebviewHtml } from "./html.js";
import {
  connectPresenceBridge,
  type ModelerEditorPresenceOptions,
  type PresenceBridge,
} from "./presence-bridge.js";
import { connectThemeBridge, currentAppearance, type ThemeBridgeOptions } from "./theme-bridge.js";
import type {
  DisposableLike,
  EditorWebviewPanelLike,
  TextDocumentLike,
  UriLike,
  VsCodeEditorLike,
} from "./types.js";

/** The modeler's diagnostics, as functions of the document (each notation finds its own problems). */
export interface ModelerEditorDiagnostics<Document extends TextDocumentLike = TextDocumentLike> {
  /**
   * Finds the problems of `document`, keeps them where the Problems view reads them (the modeler's
   * `DiagnosticCollection`) and returns the pill's counts. Called when the editor opens, when its
   * webview is ready and after every change of the text, the webview's own edits included: an
   * edit on the canvas can add or remove a finding.
   */
  refresh(document: Document): ProblemCounts;
  /** The editor of `document` closed: drop what only it kept up to date. */
  clear?: ((document: Document) => void) | undefined;
}

/** One open editor, for the modeler's own messages and hooks. */
export interface ModelerEditor<Document extends TextDocumentLike = TextDocumentLike> {
  readonly document: Document;
  readonly panel: EditorWebviewPanelLike;
  /** Posts to this editor's webview. */
  post(message: unknown): PromiseLike<boolean>;
  /** Resolves once every edit queued so far has landed or was refused. */
  written(): Promise<void>;
}

export interface ModelerEditorOptions<
  Document extends TextDocumentLike = TextDocumentLike,
  Message extends TypedMessage = TypedMessage,
> {
  /** `contributes.customEditors[].viewType` of the extension's `package.json`. */
  viewType: string;
  /** The webview document's `<title>`. */
  title: string;
  /** The modes the webview can show, for the theme bridge and the HTML's first paint. */
  themes: readonly Theme[];
  /** Full key of `miragon.<modeler>.colorTheme`; omit until the modeler can show dark. */
  settingKey?: string | undefined;
  /** `<html lang>`, the tool's UI language; default `"en"`. */
  lang?: string | undefined;
  /** The folder of the webview bundle in the extension, its only local resource root; default `"dist"`. */
  bundleDirectory?: string | undefined;
  /** The bundle's script in `bundleDirectory`; default `"webview.js"`. */
  script?: string | undefined;
  /** The bundle's stylesheets in `bundleDirectory`, in load order; default `["webview.css"]`. */
  styles?: readonly string[] | undefined;
  /** `inlineStyles` of `renderWebviewHtml`; default `true`. */
  inlineStyles?: boolean | undefined;
  /**
   * "Insert example" of the empty-file hint: the document's text with the example in, written as
   * one edit (guide §13.5) and imported like any change the webview did not make. `undefined`
   * leaves the document as it is. Without it the message is ignored.
   */
  insertExample?: ((documentText: string) => string | undefined) | undefined;
  /** The problems behind the pill; without them the webview gets no `problems` message. */
  diagnostics?: ModelerEditorDiagnostics<Document> | undefined;
  /** The webview's messages the plumbing does not answer itself, such as an export. */
  onMessage?: ((message: Message, editor: ModelerEditor<Document>) => unknown) | undefined;
  /** Runs when an editor opens; what it returns is disposed with the editor. */
  onDidOpen?: ((editor: ModelerEditor<Document>) => DisposableLike | void) | undefined;
  /**
   * designIQ's live presence for a document it holds a room of (`connectPresenceBridge`): the
   * page's `vsCodeEditorHost().presence` then shows the peers and shares the selection. Without
   * it the editor takes no handle.
   */
  presence?: ModelerEditorPresenceOptions | undefined;
}

export interface ModelerEditorRegistration<
  Document extends TextDocumentLike = TextDocumentLike,
> extends DisposableLike {
  /**
   * Shows the editor a command without a resource means and returns its document: the focused
   * editor, else the open editor focused last (a walkthrough link or a Command Palette entry takes
   * the focus from the editor it means), which is shown and takes the focus, so a command that
   * opens something `ViewColumn.Beside` opens it beside that editor, not beside the walkthrough.
   * `undefined` while no editor is open, as before VS Code resolves a tab it restored.
   */
  revealActiveDocument(): Document["uri"] | undefined;
  /**
   * Posts `{ type: "command", name }` to the editor of `uri`, or without `uri` to the focused
   * editor, never to one focused earlier. `false` when there is no such editor.
   */
  runCommand(name: string, uri?: UriLike): boolean;
  dispose(): void;
}

interface OpenEditor<Uri extends UriLike> {
  readonly uri: Uri;
  readonly panel: EditorWebviewPanelLike;
}

const PROBLEMS_VIEW_COMMAND = "workbench.actions.view.problems";

/**
 * What one editor's problems pill shows, as the extension last posted it.
 */
class PostedProblems {
  // Undefined until the webview is ready: before, it has no pill to keep in step.
  #summary: string | undefined;

  constructor(private readonly post: (message: DocumentHostMessage) => PromiseLike<boolean>) {}

  /** Posts the counts whatever the pill showed: a reloaded webview has forgotten it. */
  reset(counts: ProblemCounts): PromiseLike<boolean> {
    this.#summary = PostedProblems.#summaryOf(counts);
    return this.post({ type: "problems", count: counts.count, errors: counts.errors });
  }

  /** Posts the counts once the webview is ready and they changed. */
  refresh(counts: ProblemCounts): void {
    if (this.#summary === undefined || this.#summary === PostedProblems.#summaryOf(counts)) return;
    void this.reset(counts);
  }

  static #summaryOf(counts: ProblemCounts): string {
    return `${counts.count}:${counts.errors}`;
  }
}

/**
 * The open editors of one registration and the order they were focused in.
 */
class OpenEditors<Uri extends UriLike> {
  readonly #byDocument = new Map<string, OpenEditor<Uri>>();
  /** The open editors, the one focused last first. */
  readonly #focusOrder: OpenEditor<Uri>[] = [];
  #focused: OpenEditor<Uri> | undefined;

  add(key: string, entry: OpenEditor<Uri>): void {
    this.#byDocument.set(key, entry);
    if (entry.panel.active) {
      this.#focused = entry;
      this.#focusOrder.unshift(entry);
    } else {
      this.#focusOrder.push(entry);
    }
  }

  viewStateChanged(entry: OpenEditor<Uri>): void {
    if (entry.panel.active) {
      this.#focused = entry;
      this.#forget(entry);
      this.#focusOrder.unshift(entry);
    } else if (this.#focused === entry) {
      this.#focused = undefined;
    }
  }

  remove(key: string, entry: OpenEditor<Uri>): void {
    if (this.#byDocument.get(key) === entry) this.#byDocument.delete(key);
    if (this.#focused === entry) this.#focused = undefined;
    this.#forget(entry);
  }

  lastFocused(): OpenEditor<Uri> | undefined {
    return this.#focusOrder[0];
  }

  /** The editor of `uri`, or without `uri` the focused one. */
  target(uri: UriLike | undefined): OpenEditor<Uri> | undefined {
    return uri ? this.#byDocument.get(uri.toString()) : this.#focused;
  }

  #forget(entry: OpenEditor<Uri>): void {
    const index = this.#focusOrder.indexOf(entry);
    if (index !== -1) this.#focusOrder.splice(index, 1);
  }
}

/** What every editor of one registration shares. */
interface EditorSetup<Document extends TextDocumentLike, Message extends TypedMessage> {
  readonly vscode: VsCodeEditorLike;
  readonly extensionUri: UriLike;
  readonly options: ModelerEditorOptions<Document, Message>;
  readonly bridgeOptions: ThemeBridgeOptions;
  readonly editors: OpenEditors<Document["uri"]>;
}

/**
 * One open editor: its webview, the writes of its edits, its problems and its messages.
 */
class DocumentEditor<Document extends TextDocumentLike, Message extends TypedMessage> {
  readonly #setup: EditorSetup<Document, Message>;
  readonly #document: Document;
  readonly #panel: EditorWebviewPanelLike;
  readonly #key: string;
  readonly #writer: DocumentWriter;
  readonly #editor: ModelerEditor<Document>;
  readonly #entry: OpenEditor<Document["uri"]>;
  readonly #postedProblems: PostedProblems;
  readonly #subscriptions: DisposableLike[] = [];
  #presence: PresenceBridge | undefined;

  constructor(
    setup: EditorSetup<Document, Message>,
    document: Document,
    panel: EditorWebviewPanelLike,
  ) {
    this.#setup = setup;
    this.#document = document;
    this.#panel = panel;
    this.#key = document.uri.toString();
    const writer = (this.#writer = createDocumentWriter(setup.vscode, document));
    const post = (message: unknown): PromiseLike<boolean> => panel.webview.postMessage(message);
    this.#editor = { document, panel, post, written: () => writer.settled() };
    this.#entry = { uri: document.uri, panel };
    this.#postedProblems = new PostedProblems(post);
  }

  /** Shows the editor and keeps it in step until its panel closes. */
  open(): void {
    const { vscode, options, editors } = this.#setup;
    const panel = this.#panel;
    this.#writeHtml();
    editors.add(this.#key, this.#entry);
    if (options.presence) {
      this.#presence = connectPresenceBridge(vscode, this.#document.uri, panel, options.presence);
      this.#subscriptions.push(this.#presence);
    }
    this.#subscriptions.push(
      connectThemeBridge(vscode, panel, this.#setup.bridgeOptions),
      vscode.workspace.onDidChangeTextDocument((event) => {
        if (event.document.uri.toString() !== this.#key) return;
        // A save or a dirty-state change fires without a content change: nothing to sync.
        if (event.contentChanges.length === 0) return;
        // The sync first: a modeler's diagnostics that throw keep neither a change from the canvas
        // nor an echo in the writer, where it would swallow a later change back to that text.
        if (!this.#writer.consumeEcho()) this.#resync();
        this.#refreshProblems();
      }),
      panel.webview.onDidReceiveMessage((message) =>
        isTypedMessage(message) ? this.#receive(message) : undefined,
      ),
      panel.onDidChangeViewState(() => editors.viewStateChanged(this.#entry)),
    );
    panel.onDidDispose(() => this.#close());
    // A hook that throws fails the editor in VS Code: nothing of it may stay focused or reachable.
    try {
      options.diagnostics?.refresh(this.#document);
      const opened = options.onDidOpen?.(this.#editor);
      if (opened) this.#subscriptions.push(opened);
    } catch (error) {
      this.#close();
      throw error;
    }
  }

  #writeHtml(): void {
    const { vscode, extensionUri, options } = this.#setup;
    const { webview } = this.#panel;
    const bundle = vscode.Uri.joinPath(extensionUri, options.bundleDirectory ?? "dist");
    webview.options = { enableScripts: true, localResourceRoots: [bundle] };
    const asset = (file: string): string =>
      webview.asWebviewUri(vscode.Uri.joinPath(bundle, file)).toString();
    webview.html = renderWebviewHtml({
      cspSource: webview.cspSource,
      scriptUri: asset(options.script ?? "webview.js"),
      styleUris: (options.styles ?? ["webview.css"]).map(asset),
      title: options.title,
      lang: options.lang ?? "en",
      appearance: currentAppearance(vscode, this.#setup.bridgeOptions),
      inlineStyles: options.inlineStyles,
    });
  }

  #post(message: DocumentHostMessage): PromiseLike<boolean> {
    return this.#editor.post(message);
  }

  #refreshProblems(): void {
    const { diagnostics } = this.#setup.options;
    if (diagnostics) this.#postedProblems.refresh(diagnostics.refresh(this.#document));
  }

  #resync(): void {
    void this.#post({ type: "update", text: this.#document.getText() });
  }

  /** The page's messages: the editor answers them, and the presence bridge hears them too. */
  #receive(message: TypedMessage): Promise<unknown> | undefined {
    // `init` first: the page shows the document before the peers on it
    const answered =
      message.type === PRESENCE_PUBLISH_MESSAGE_TYPE ? undefined : this.#answer(message);
    this.#presence?.receive(message);
    return answered;
  }

  async #answer(message: TypedMessage): Promise<unknown> {
    const { vscode, options } = this.#setup;
    const { diagnostics, insertExample } = options;
    switch (message.type) {
      case "ready": {
        await this.#post({ type: "init", text: this.#document.getText() });
        if (!diagnostics) return undefined;
        // A reloaded webview sends `ready` again.
        return this.#postedProblems.reset(diagnostics.refresh(this.#document));
      }
      case "edit":
        return this.#writeEdit(message.text);
      case "insertExample":
        if (!insertExample) return undefined;
        return this.#writer.write(insertExample, { suppressEcho: false });
      case "showProblems":
        return vscode.commands.executeCommand(PROBLEMS_VIEW_COMMAND);
      case "info":
        if (typeof message.message !== "string") return undefined;
        return vscode.window.showInformationMessage(message.message);
      case "error":
        if (typeof message.message !== "string") return undefined;
        return vscode.window.showErrorMessage(message.message);
      default:
        return options.onMessage?.(message as Message, this.#editor);
    }
  }

  async #writeEdit(text: unknown): Promise<undefined> {
    if (typeof text !== "string") return undefined;
    const written = await this.#writer.write(() => text, { suppressEcho: true });
    // The canvas already shows the change: when the document refused it, show the document
    // again, unless a newer edit is queued, whose outcome decides instead.
    if (!written && this.#writer.pending === 0) this.#resync();
    return undefined;
  }

  #close(): void {
    for (const subscription of this.#subscriptions.splice(0)) subscription.dispose();
    this.#setup.options.diagnostics?.clear?.(this.#document);
    this.#setup.editors.remove(this.#key, this.#entry);
  }
}

/**
 * Registers a custom text editor whose document stays the source of truth: VS Code keeps dirty
 * state, saving, Git, diff and the undo history, and the webview shows the canvas in the shell.
 * Per editor it writes the shell's webview HTML, connects the theme bridge, answers `ready` with
 * the text, writes every `edit` as one minimal `WorkspaceEdit` and posts every other change as an
 * `update`, keeps the problems pill in step with `diagnostics`, and answers "Insert example",
 * "Show in Problems view" and the `info` and `error` notifications. `vscode` is the extension's own
 * namespace.
 */
export function registerModelerEditor<
  Document extends TextDocumentLike = TextDocumentLike,
  Message extends TypedMessage = TypedMessage,
>(
  vscode: VsCodeEditorLike,
  context: { readonly extensionUri: UriLike },
  options: ModelerEditorOptions<Document, Message>,
): ModelerEditorRegistration<Document> {
  const editors = new OpenEditors<Document["uri"]>();
  const setup: EditorSetup<Document, Message> = {
    vscode,
    extensionUri: context.extensionUri,
    options,
    bridgeOptions: { themes: options.themes, settingKey: options.settingKey },
    editors,
  };
  const registration = vscode.window.registerCustomEditorProvider(
    options.viewType,
    {
      // VS Code hands its own documents to the provider it registered: `Document` is their type.
      resolveCustomTextEditor: (document, panel) =>
        new DocumentEditor(setup, document as Document, panel).open(),
    },
    {
      // A hidden tab keeps document, view and selection (and may report 0 × 0 meanwhile).
      webviewOptions: { retainContextWhenHidden: true },
      supportsMultipleEditorsPerDocument: false,
    },
  );

  return {
    revealActiveDocument() {
      const last = editors.lastFocused();
      if (!last) return undefined;
      if (!last.panel.active) last.panel.reveal(undefined, false);
      return last.uri;
    },
    runCommand(name, uri) {
      const editor = editors.target(uri);
      if (!editor) return false;
      void editor.panel.webview.postMessage({
        type: "command",
        name,
      } satisfies DocumentHostMessage);
      return true;
    },
    dispose: () => void registration.dispose(),
  };
}
