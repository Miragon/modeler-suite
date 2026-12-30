import { DESIGN_IQ_EXTENSION_ID } from "../vscode/extension/index.js";
import type {
  ColorThemeLike,
  CustomEditorRegistrationOptions,
  CustomTextEditorProviderLike,
  DisposableLike,
  EditorWebviewPanelLike,
  PositionLike,
  RangeLike,
  TextDocumentChangeEventLike,
  TextDocumentLike,
  UriLike,
  VsCodeEditorLike,
  WebviewLike,
  WorkspaceEditLike,
} from "../vscode/extension/index.js";
import {
  createDesignIqStub,
  type DesignIqStub,
  type DesignIqStubOptions,
} from "./design-iq-stub.js";

/*
 * A stand-in for the extension host's `vscode` namespace as `registerModelerEditor` uses it: text
 * documents with VS Code's line semantics and undo history, workspace edits, custom editors and
 * their webview panels. DOM-free, so it runs in a unit test and in a webview test page alike.
 */

/** The line break VS Code keeps for a document and writes every inserted `\n` as. */
export type EndOfLine = "\n" | "\r\n";

class StubUri implements UriLike {
  constructor(
    readonly scheme: string,
    readonly path: string,
  ) {}

  toString(): string {
    return `${this.scheme}://${this.path}`;
  }
}

class StubRange implements RangeLike {
  readonly start: PositionLike;
  readonly end: PositionLike;

  constructor(startLine: number, startCharacter: number, endLine: number, endCharacter: number) {
    this.start = { line: startLine, character: startCharacter };
    this.end = { line: endLine, character: endCharacter };
  }
}

/** One replacement of a `WorkspaceEdit`. */
export interface StubTextEdit {
  readonly uri: UriLike;
  readonly range: RangeLike;
  readonly text: string;
}

class StubWorkspaceEdit implements WorkspaceEditLike {
  readonly #edits: StubTextEdit[] = [];

  get edits(): readonly StubTextEdit[] {
    return this.#edits;
  }

  replace(uri: UriLike, range: RangeLike, text: string): void {
    this.#edits.push({ uri, range, text });
  }
}

/** VS Code logs what a listener throws and goes on: the edit that fired the event still applies. */
class Emitter<T> {
  private readonly listeners = new Set<(value: T) => unknown>();

  constructor(private readonly onListenerError: (error: unknown) => void) {}

  readonly event = (listener: (value: T) => unknown): DisposableLike => {
    this.listeners.add(listener);
    return { dispose: () => this.listeners.delete(listener) };
  };

  fire(value: T): unknown[] {
    return [...this.listeners].map((listener) => {
      try {
        return listener(value);
      } catch (error) {
        this.onListenerError(error);
        return undefined;
      }
    });
  }
}

export interface StubTextDocument extends TextDocumentLike {
  readonly uri: UriLike;
  readonly eol: EndOfLine;
  /** Whether VS Code refuses every edit, as for a file opened read-only. */
  readOnly: boolean;
}

interface DocumentState {
  readonly document: StubTextDocument;
  text: string;
  readonly undoStack: string[];
  readonly redoStack: string[];
}

export interface StubWebviewPanel extends EditorWebviewPanelLike {
  readonly webview: WebviewLike;
  /** Everything the extension posted to the webview, the theme bridge's messages included. */
  readonly posted: readonly unknown[];
  /**
   * Delivers a message of the webview to the extension's listeners, as VS Code does, and resolves
   * once what they returned has settled.
   */
  receive(message: unknown): Promise<void>;
  /** Every `reveal` the extension called, in order. */
  readonly revealed: readonly {
    readonly viewColumn: number | undefined;
    readonly preserveFocus: boolean;
  }[];
  /** Moves the focus to the panel or away from it. */
  setActive(active: boolean): void;
  setVisible(visible: boolean): void;
  /** Closes the editor. */
  dispose(): void;
}

export interface OpenCustomEditorOptions {
  /** Whether the editor opens with the focus; default `true`. */
  active?: boolean | undefined;
  /** Where the extension's messages go besides `posted`, such as the test page's `window`. */
  deliver?: ((message: unknown) => void) | undefined;
}

export interface VsCodeHostStub {
  /** The namespace to hand to `registerModelerEditor`. */
  readonly vscode: VsCodeEditorLike;
  /** `context.extensionUri` */
  readonly extensionUri: UriLike;
  /** designIQ's extension, unless the options left it out. */
  readonly designIq: DesignIqStub | undefined;
  /**
   * A text document; its line break is the one `text` uses first, unless `eol` says otherwise.
   * `scheme` is the uri's, default `file` (designIQ's live documents are `designiq:`).
   */
  openTextDocument(
    path: string,
    text: string,
    options?: { eol?: EndOfLine | undefined; scheme?: string | undefined },
  ): StubTextDocument;
  /** VS Code opening `document` in the custom editor of `viewType` registered last. */
  openCustomEditor(
    viewType: string,
    document: StubTextDocument,
    options?: OpenCustomEditorOptions,
  ): Promise<StubWebviewPanel>;
  /** The text editor, Git or a formatter: replaces the whole text, one undo step. */
  replaceText(document: StubTextDocument, text: string): void;
  /** VS Code's undo of the document; `false` with nothing to undo. */
  undo(document: StubTextDocument): boolean;
  redo(document: StubTextDocument): boolean;
  /** A save: the dirty state changes, the text does not (a change event without content changes). */
  save(document: StubTextDocument): void;
  /**
   * Holds every `applyEdit` from now on until the returned function runs, as VS Code applies an
   * edit in its main thread, later than the extension asked.
   */
  holdEdits(): () => void;
  /** Every replacement VS Code applied, in order. */
  readonly appliedEdits: readonly StubTextEdit[];
  /** Every command the extension executed, with its arguments. */
  readonly executedCommands: ReadonlyArray<{ command: string; args: readonly unknown[] }>;
  /** Every notification the extension showed. */
  readonly notifications: ReadonlyArray<{ severity: "info" | "error"; message: string }>;
  /** Every error an event listener threw, which VS Code logs; the other listeners still ran. */
  readonly listenerErrors: readonly unknown[];
  /** Switches VS Code's color theme kind: 1 Light, 2 Dark, 3 High Contrast, 4 High Contrast Light. */
  setColorThemeKind(kind: number): void;
}

export interface VsCodeHostStubOptions {
  /** designIQ's extension as `vscode.extensions` finds it; `false`: not installed. Default: installed, not active. */
  designIq?: DesignIqStubOptions | false | undefined;
}

/**
 * Offsets and line breaks of a stub document's text, in the line break the document keeps.
 */
class StubText {
  readonly #eol: EndOfLine;

  constructor(eol: EndOfLine) {
    this.#eol = eol;
  }

  /** `text` with `edit` applied. */
  edited(text: string, edit: StubTextEdit): string {
    const lines = text.split(/\r\n|\n/);
    const start = this.#offsetOf(lines, edit.range.start);
    const end = this.#offsetOf(lines, edit.range.end);
    return text.slice(0, start) + this.withLineBreak(edit.text) + text.slice(end);
  }

  /** Inserted text takes the document's line break, as in VS Code. */
  withLineBreak(text: string): string {
    return text.replace(/\r\n|\n/g, this.#eol);
  }

  #offsetOf(lines: readonly string[], position: PositionLike): number {
    let offset = 0;
    for (let line = 0; line < position.line; line++)
      offset += (lines[line] ?? "").length + this.#eol.length;
    return offset + position.character;
  }
}

type ViewStateChange = {
  readonly webviewPanel: { readonly visible: boolean; readonly active: boolean };
};

/**
 * A custom editor's webview panel, as VS Code hands it to the provider.
 */
class StubPanel implements StubWebviewPanel {
  readonly webview: WebviewLike;
  readonly #posted: unknown[] = [];
  readonly #revealed: { viewColumn: number | undefined; preserveFocus: boolean }[] = [];
  readonly #received: Emitter<unknown>;
  readonly #viewStateChanged: Emitter<ViewStateChange>;
  readonly #disposed: Emitter<void>;
  readonly onDidChangeViewState: Emitter<ViewStateChange>["event"];
  readonly onDidDispose: Emitter<void>["event"];
  #active: boolean;
  #visible = true;
  #isDisposed = false;

  constructor(
    active: boolean,
    deliver: ((message: unknown) => void) | undefined,
    reportListenerError: (error: unknown) => void,
  ) {
    this.#active = active;
    this.#received = new Emitter<unknown>(reportListenerError);
    this.#viewStateChanged = new Emitter<ViewStateChange>(reportListenerError);
    this.#disposed = new Emitter<void>(reportListenerError);
    this.onDidChangeViewState = this.#viewStateChanged.event;
    this.onDidDispose = this.#disposed.event;
    const posted = this.#posted;
    const isDisposed = () => this.#isDisposed;
    this.webview = {
      options: {},
      html: "",
      cspSource: "vscode-webview://stub",
      asWebviewUri: (uri) => new StubUri("vscode-webview", uri.path),
      postMessage(message) {
        if (isDisposed()) return Promise.resolve(false);
        posted.push(message);
        deliver?.(message);
        return Promise.resolve(true);
      },
      onDidReceiveMessage: this.#received.event,
    };
  }

  get active(): boolean {
    return this.#active;
  }

  get visible(): boolean {
    return this.#visible;
  }

  get posted(): readonly unknown[] {
    return this.#posted;
  }

  get revealed(): StubWebviewPanel["revealed"] {
    return this.#revealed;
  }

  async receive(message: unknown): Promise<void> {
    await Promise.all(this.#received.fire(message));
  }

  setActive(next: boolean): void {
    this.#active = next;
    this.#viewStateChanged.fire({ webviewPanel: this });
  }

  setVisible(next: boolean): void {
    this.#visible = next;
    this.#viewStateChanged.fire({ webviewPanel: this });
  }

  reveal(viewColumn?: number, preserveFocus = false): void {
    if (this.#isDisposed) return;
    this.#revealed.push({ viewColumn, preserveFocus });
    const active = this.#active || !preserveFocus;
    if (this.#visible && this.#active === active) return;
    this.#visible = true;
    this.#active = active;
    this.#viewStateChanged.fire({ webviewPanel: this });
  }

  dispose(): void {
    if (this.#isDisposed) return;
    this.#isDisposed = true;
    this.#disposed.fire();
  }
}

/**
 * The fake extension host: its documents, custom editors, edits and what the extension did.
 */
class StubHost implements VsCodeHostStub {
  readonly vscode: VsCodeEditorLike;
  readonly extensionUri: UriLike = new StubUri("file", "/extension");
  readonly designIq: DesignIqStub | undefined;
  readonly #listenerErrors: unknown[] = [];
  readonly #documents = new Map<string, DocumentState>();
  readonly #providers = new Map<string, CustomTextEditorProviderLike>();
  readonly #documentChanged: Emitter<TextDocumentChangeEventLike>;
  readonly #themeChanged: Emitter<ColorThemeLike>;
  readonly #appliedEdits: StubTextEdit[] = [];
  readonly #executedCommands: Array<{ command: string; args: readonly unknown[] }> = [];
  readonly #notifications: Array<{ severity: "info" | "error"; message: string }> = [];
  #held: Array<() => void> | undefined;
  #colorThemeKind = 1;

  constructor(options: VsCodeHostStubOptions) {
    this.designIq = options.designIq === false ? undefined : createDesignIqStub(options.designIq);
    this.#documentChanged = new Emitter(this.#reportListenerError);
    this.#themeChanged = new Emitter(this.#reportListenerError);
    this.vscode = this.#namespace();
  }

  get appliedEdits(): readonly StubTextEdit[] {
    return this.#appliedEdits;
  }

  get executedCommands(): VsCodeHostStub["executedCommands"] {
    return this.#executedCommands;
  }

  get notifications(): VsCodeHostStub["notifications"] {
    return this.#notifications;
  }

  get listenerErrors(): readonly unknown[] {
    return this.#listenerErrors;
  }

  openTextDocument(
    path: string,
    text: string,
    options: { eol?: EndOfLine | undefined; scheme?: string | undefined } = {},
  ): StubTextDocument {
    const eol: EndOfLine = options.eol ?? (/\r\n/.exec(text) ? "\r\n" : "\n");
    const uri = new StubUri(options.scheme ?? "file", path);
    const lines = (): string[] => state.text.split(/\r\n|\n/);
    const document: StubTextDocument = {
      uri,
      eol,
      readOnly: false,
      get lineCount() {
        return lines().length;
      },
      lineAt(line) {
        const lineText = lines()[line];
        if (lineText === undefined) throw new Error(`Illegal value for \`line\`: ${line}`);
        return { text: lineText };
      },
      getText: () => state.text,
    };
    const state: DocumentState = {
      document,
      text: new StubText(eol).withLineBreak(text),
      undoStack: [],
      redoStack: [],
    };
    this.#documents.set(uri.toString(), state);
    return document;
  }

  async openCustomEditor(
    viewType: string,
    document: StubTextDocument,
    options: OpenCustomEditorOptions = {},
  ): Promise<StubWebviewPanel> {
    const provider = this.#providers.get(viewType);
    if (!provider) throw new Error(`No custom editor is registered for ${viewType}.`);
    const panel = new StubPanel(options.active ?? true, options.deliver, this.#reportListenerError);
    await provider.resolveCustomTextEditor(document, panel, {});
    return panel;
  }

  replaceText(document: StubTextDocument, text: string): void {
    const state = this.#stateOf(document.uri);
    if (!state) throw new Error(`${document.uri.toString()} is not open.`);
    state.undoStack.push(state.text);
    state.redoStack.length = 0;
    this.#setText(state, new StubText(document.eol).withLineBreak(text), { text });
  }

  undo(document: StubTextDocument): boolean {
    const state = this.#stateOf(document.uri);
    const before = state?.undoStack.pop();
    if (!state || before === undefined) return false;
    state.redoStack.push(state.text);
    this.#setText(state, before, { undo: true });
    return true;
  }

  redo(document: StubTextDocument): boolean {
    const state = this.#stateOf(document.uri);
    const after = state?.redoStack.pop();
    if (!state || after === undefined) return false;
    state.undoStack.push(state.text);
    this.#setText(state, after, { redo: true });
    return true;
  }

  save(document: StubTextDocument): void {
    this.#documentChanged.fire({ document, contentChanges: [] });
  }

  holdEdits(): () => void {
    const queue: Array<() => void> = [];
    this.#held = queue;
    return () => {
      if (this.#held === queue) this.#held = undefined;
      for (const apply of queue.splice(0)) apply();
    };
  }

  setColorThemeKind(kind: number): void {
    this.#colorThemeKind = kind;
    this.#themeChanged.fire({ kind });
  }

  readonly #reportListenerError = (error: unknown): void => {
    this.#listenerErrors.push(error);
    console.error("@miragon/modeler-shell VS Code host stub: an event listener threw", error);
  };

  #stateOf(uri: UriLike): DocumentState | undefined {
    return this.#documents.get(uri.toString());
  }

  #setText(state: DocumentState, text: string, change: unknown): void {
    state.text = text;
    this.#documentChanged.fire({ document: state.document, contentChanges: [change] });
  }

  #applyNow(edit: StubWorkspaceEdit): boolean {
    const states = edit.edits.map((each) => this.#stateOf(each.uri));
    if (states.some((state) => !state || state.document.readOnly)) return false;
    edit.edits.forEach((each, index) => {
      const state = states[index]!;
      const before = state.text;
      const after = new StubText(state.document.eol).edited(before, each);
      state.undoStack.push(before);
      state.redoStack.length = 0;
      this.#appliedEdits.push(each);
      this.#setText(state, after, { range: each.range, text: each.text });
    });
    return true;
  }

  #applyEdit(edit: WorkspaceEditLike): Promise<boolean> {
    if (!(edit instanceof StubWorkspaceEdit)) {
      return Promise.reject(new Error("The edit was not built with this stub's WorkspaceEdit."));
    }
    if (!this.#held) return Promise.resolve(this.#applyNow(edit));
    const queue = this.#held;
    return new Promise<boolean>((resolve) => queue.push(() => resolve(this.#applyNow(edit))));
  }

  #registerCustomEditorProvider(
    viewType: string,
    provider: CustomTextEditorProviderLike,
  ): DisposableLike {
    const providers = this.#providers;
    providers.set(viewType, provider);
    return {
      dispose: () => {
        if (providers.get(viewType) === provider) providers.delete(viewType);
      },
    };
  }

  #namespace(): VsCodeEditorLike {
    const activeColorTheme = (): ColorThemeLike => ({ kind: this.#colorThemeKind });
    const configurationChanged = new Emitter<{ affectsConfiguration(section: string): boolean }>(
      this.#reportListenerError,
    );
    return {
      window: {
        get activeColorTheme() {
          return activeColorTheme();
        },
        onDidChangeActiveColorTheme: this.#themeChanged.event,
        registerCustomEditorProvider: (
          viewType: string,
          provider: CustomTextEditorProviderLike,
          _options?: CustomEditorRegistrationOptions,
        ) => this.#registerCustomEditorProvider(viewType, provider),
        showInformationMessage: (message: string) => {
          this.#notifications.push({ severity: "info", message });
          return Promise.resolve(undefined);
        },
        showErrorMessage: (message: string) => {
          this.#notifications.push({ severity: "error", message });
          return Promise.resolve(undefined);
        },
      },
      workspace: {
        getConfiguration: () => ({ get: () => undefined }),
        onDidChangeConfiguration: configurationChanged.event,
        onDidChangeTextDocument: this.#documentChanged.event,
        applyEdit: (edit: WorkspaceEditLike) => this.#applyEdit(edit),
      },
      commands: {
        executeCommand: (command: string, ...args: unknown[]) => {
          this.#executedCommands.push({ command, args });
          return Promise.resolve(undefined);
        },
      },
      Uri: {
        joinPath: (base: UriLike, ...segments: string[]) =>
          new StubUri(base.scheme, [base.path.replace(/\/$/, ""), ...segments].join("/")),
      },
      Range: StubRange,
      WorkspaceEdit: StubWorkspaceEdit,
      extensions: {
        getExtension: (id: string) =>
          id === DESIGN_IQ_EXTENSION_ID ? this.designIq?.extension : undefined,
      },
    };
  }
}

/** A fake `vscode` for the document plumbing, in Node or in a test page. */
export function createVsCodeHostStub(options: VsCodeHostStubOptions = {}): VsCodeHostStub {
  return new StubHost(options);
}
