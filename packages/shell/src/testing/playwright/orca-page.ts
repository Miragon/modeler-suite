import type { Page } from "playwright-core";
import type { Size } from "../../core/index.js";
import type { OpenContext } from "../harness.js";
import type { OrcaColorScheme, OrcaEditorStub } from "../orca-stub.js";
import { READY_FLAGS, TEST_PAGE_PARAMETERS } from "../test-page.js";
import { IdeEditorPage } from "./ide-editor-page.js";

export interface OrcaOpenOptions {
  /** Default 1280 × 900. */
  readonly size?: Size | undefined;
  /** The mode of Orca's window; default light. */
  readonly theme?: OrcaColorScheme | undefined;
  /** One of the test page's documents by name; default its example. */
  readonly document?: string | undefined;
  /** A document text of the test's own, instead of `document`. */
  readonly text?: string | undefined;
  /** The tab opens read-only. */
  readonly readOnly?: boolean | undefined;
}

/** What the Orca stub knows of the editor's tab, after the session sent what it held back. */
export interface OrcaTab {
  readonly text: string;
  readonly disk: string;
  readonly dirty: boolean;
  /** Orca's Reload/Overwrite banner. */
  readonly banner: boolean;
  /** How many edits the editor sent. */
  readonly edits: number;
}

const DEFAULT_SIZE: Size = { width: 1280, height: 900 };

type StubWindow = Window & { __modelerShellOrcaStub?: OrcaEditorStub };

/**
 * A page object for a modeler's Orca custom editor on its test page (`OrcaEditorTestPage` of
 * `./testing/orca-stub`, served at `path`): opening it, Orca's tab and the parts the page
 * publishes.
 */
export class OrcaPage extends IdeEditorPage {
  readonly #path: string;

  constructor(page: Page, { path = "/orca-test.html" }: { readonly path?: string } = {}) {
    super(page);
    this.#path = path;
  }

  /** Opens the editor as Orca would and resolves once its first import has settled. */
  async open(options: OrcaOpenOptions = {}): Promise<void> {
    await this.page.setViewportSize(options.size ?? DEFAULT_SIZE);
    const search = new URLSearchParams({ [TEST_PAGE_PARAMETERS.theme]: options.theme ?? "light" });
    if (options.document !== undefined) search.set(TEST_PAGE_PARAMETERS.document, options.document);
    if (options.text !== undefined) search.set(TEST_PAGE_PARAMETERS.text, options.text);
    if (options.readOnly) search.set(TEST_PAGE_PARAMETERS.readOnly, "");
    await this.page.goto(`${this.#path}?${search.toString()}`);
    await this.page.waitForFunction(
      (flag) => (window as unknown as Record<string, unknown>)[flag] === true,
      READY_FLAGS.orca,
    );
  }

  /**
   * The kit's `open`. Orca has no high-contrast theme: the editor follows the system's
   * `prefers-contrast`, which the page emulates for the requested contrast.
   */
  async openFor({ size, requested, document }: OpenContext): Promise<void> {
    await this.page.emulateMedia({ contrast: requested.kontrast ? "more" : "no-preference" });
    await this.open({ size, theme: requested.theme, document });
  }

  /** What the stub knows of Orca's tab, after the session sent what it held back. */
  tab(): Promise<OrcaTab> {
    return this.page.evaluate(async () => {
      const stub = (window as StubWindow).__modelerShellOrcaStub;
      if (!stub) throw new Error("the page has no Orca stub");
      await stub.idle();
      return {
        text: stub.text,
        disk: stub.disk,
        dirty: stub.dirty,
        banner: stub.banner,
        edits: stub.edits.length,
      };
    });
  }

  /** An outside change Orca hands a clean tab. */
  async replace(text: string): Promise<void> {
    await this.page.evaluate((next) => {
      const stub = (window as StubWindow).__modelerShellOrcaStub;
      if (!stub) throw new Error("the page has no Orca stub");
      stub.replace(next);
    }, text);
  }

  protected deliverOutsideChange(text: string): Promise<void> {
    return this.replace(text);
  }
}
