import type { Page } from "playwright-core";
import type { Appearance, Size } from "../../core/index.js";
import { vsCodeStubSearch, type OpenContext } from "../harness.js";
import { READY_FLAGS, TEST_PAGE_PARAMETERS } from "../test-page.js";
import type { VsCodeWebviewStub } from "../vscode-stub.js";
import { IdeEditorPage } from "./ide-editor-page.js";

/** A message the webview posted to the extension host, or one the host posts to the webview. */
export interface PostedMessage {
  readonly type: string;
  readonly [key: string]: unknown;
}

export interface VsCodeWebviewOpenOptions {
  /** Default 1280 × 900. */
  readonly size?: Size | undefined;
  /** VS Code's color theme; default light. */
  readonly requested?: Appearance | undefined;
  /** One of the test page's documents by name; default its example. */
  readonly document?: string | undefined;
  /** A document text of the test's own, instead of `document`. */
  readonly text?: string | undefined;
  /** Runs the extension's document plumbing in the page too, so a test edits a real document. */
  readonly host?: boolean | undefined;
  /** What the webview stored before, as VS Code's `getState()` returns it after a reload. */
  readonly state?: unknown;
}

const DEFAULT_SIZE: Size = { width: 1280, height: 900 };
const LIGHT: Appearance = { theme: "light" };

type StubWindow = Window & { __modelerShellVsCodeStub?: VsCodeWebviewStub };

/**
 * A page object for a modeler's VS Code webview on its test page (`VsCodeWebviewTestPage` of
 * `./testing/vscode-stub`, served at `path`): opening it, the protocol with the extension host and
 * the parts the page publishes.
 */
export class VsCodeWebviewPage extends IdeEditorPage {
  readonly #path: string;

  constructor(page: Page, { path = "/webview-test.html" }: { readonly path?: string } = {}) {
    super(page);
    this.#path = path;
  }

  /** Opens the webview as VS Code would and resolves once its first import has settled. */
  async open(options: VsCodeWebviewOpenOptions = {}): Promise<void> {
    await this.page.setViewportSize(options.size ?? DEFAULT_SIZE);
    const search = new URLSearchParams(vsCodeStubSearch({ requested: options.requested ?? LIGHT }));
    if (options.document !== undefined) search.set(TEST_PAGE_PARAMETERS.document, options.document);
    if (options.text !== undefined) search.set(TEST_PAGE_PARAMETERS.text, options.text);
    if (options.host) search.set(TEST_PAGE_PARAMETERS.host, "");
    if (options.state !== undefined)
      search.set(TEST_PAGE_PARAMETERS.state, JSON.stringify(options.state));
    await this.page.goto(`${this.#path}?${search.toString()}`);
    await this.page.waitForFunction(
      (flag) => (window as unknown as Record<string, unknown>)[flag] === true,
      READY_FLAGS.vsCode,
    );
  }

  /** The kit's `open`: the size, the requested appearance and the document the case asks for. */
  openFor({ size, requested, document }: OpenContext): Promise<void> {
    return this.open({ size, requested, document });
  }

  /** Everything the webview posted to the extension host so far. */
  posted(): Promise<PostedMessage[]> {
    return this.page.evaluate(
      () => [...((window as StubWindow).__modelerShellVsCodeStub?.posted ?? [])] as PostedMessage[],
    );
  }

  /** Waits until the webview posted a message of `type` and returns the last one. */
  async waitForPosted(type: string): Promise<PostedMessage> {
    await this.page.waitForFunction(
      (wanted) =>
        ((window as StubWindow).__modelerShellVsCodeStub?.posted ?? []).some(
          (message) => (message as { type?: unknown }).type === wanted,
        ),
      type,
    );
    const messages = await this.posted();
    const last = messages.filter((message) => message.type === type).at(-1);
    if (!last) throw new Error(`the webview posted no "${type}"`);
    return last;
  }

  /** Delivers a host message the way VS Code does: a `message` event on the webview's window. */
  async postFromHost(message: PostedMessage): Promise<void> {
    await this.page.evaluate((data) => window.postMessage(data, "*"), message);
  }

  /** The kit's `show.problems`: the extension's problem counts, until the pill shows them. */
  async showProblems(count: number, errors: number): Promise<void> {
    await this.postFromHost({ type: "problems", count, errors });
    await this.page.waitForFunction(
      () => document.querySelector<HTMLElement>('[data-chrome="problems"]')?.hidden === false,
    );
  }

  protected deliverOutsideChange(text: string): Promise<void> {
    return this.postFromHost({ type: "update", text });
  }
}
