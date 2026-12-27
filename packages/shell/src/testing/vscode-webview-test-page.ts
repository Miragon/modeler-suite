import type { Theme } from "../core/index.js";
import {
  registerModelerEditor,
  type ModelerEditorOptions,
  type TypedMessage,
} from "../vscode/extension/index.js";
import {
  type PublishedEditor,
  READY_FLAGS,
  TEST_PAGE_PARAMETERS,
  type TestDocuments,
  TestPage,
} from "./test-page.js";
import {
  createVsCodeHostStub,
  type StubTextDocument,
  type StubWebviewPanel,
} from "./vscode-host-stub.js";
import { installVsCodeWebviewStub, stubOptionsFromSearch } from "./vscode-stub.js";

export interface VsCodeWebviewTestPageOptions<Message extends TypedMessage = TypedMessage> {
  /** The documents a test opens by name (`VsCodeWebviewPage.open({ document })`). */
  readonly documents: TestDocuments;
  /** What the extension passes the theme bridge. */
  readonly themes: readonly Theme[];
  /** With `host`: the extension's editor and the path of the document it opens. */
  readonly editor: {
    readonly options: ModelerEditorOptions<StubTextDocument, Message>;
    readonly path: string;
  };
  /** Imports the webview's module, once the stub stands in for VS Code. */
  loadWebview(): Promise<PublishedEditor>;
}

/**
 * The page script of a modeler's webview test page (`e2e/webview/webview-test.ts`): the webview
 * inside the VS Code stub, its parts on `window` for the tests, and with `host` the extension's
 * document plumbing in the page as well, against the stand-in for VS Code's documents.
 */
export class VsCodeWebviewTestPage<Message extends TypedMessage = TypedMessage> {
  readonly #options: VsCodeWebviewTestPageOptions<Message>;
  readonly #search: URLSearchParams;

  constructor(options: VsCodeWebviewTestPageOptions<Message>, search = location.search) {
    this.#options = options;
    this.#search = new URLSearchParams(search);
  }

  /** Runs the webview; resolves once its module is loaded, before its first import settled. */
  async start(): Promise<void> {
    const text = new TestPage(this.#options.documents, this.#search).requestedText();
    const panel = this.#search.has(TEST_PAGE_PARAMETERS.host)
      ? await this.#openInHost(text)
      : undefined;
    const storedState = this.#search.get(TEST_PAGE_PARAMETERS.state);
    // The stub must be in place before the webview runs: it calls acquireVsCodeApi() at once.
    installVsCodeWebviewStub({
      ...stubOptionsFromSearch(this.#search.toString()),
      themes: this.#options.themes,
      ...(panel ? { onPostMessage: (message: unknown) => void panel.receive(message) } : {}),
      ...(storedState === null ? {} : { state: JSON.parse(storedState) as unknown }),
    });
    TestPage.publishOnWindow(await this.#options.loadWebview(), READY_FLAGS.vsCode);
    // Without the host's plumbing, post the document the way the extension answers `ready`.
    if (!panel) window.postMessage({ type: "init", text }, "*");
  }

  async #openInHost(text: string): Promise<StubWebviewPanel> {
    const host = createVsCodeHostStub();
    const { options, path } = this.#options.editor;
    registerModelerEditor(host.vscode, { extensionUri: host.extensionUri }, options);
    const document = host.openTextDocument(path, text);
    const panel = await host.openCustomEditor(options.viewType, document, {
      deliver: (message) => window.postMessage(message, "*"),
    });
    Object.assign(window, { vscodeHost: { host, document, panel } });
    return panel;
  }
}
