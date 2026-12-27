import { installOrcaEditorStub } from "./orca-stub.js";
import {
  type PublishedEditor,
  READY_FLAGS,
  TEST_PAGE_PARAMETERS,
  type TestDocuments,
  TestPage,
} from "./test-page.js";

export interface OrcaEditorTestPageOptions {
  /** The documents a test opens by name (`OrcaPage.open({ document })`). */
  readonly documents: TestDocuments;
  /** Imports the editor's module, once the stub stands in for Orca. */
  loadEditor(): Promise<PublishedEditor>;
}

/**
 * The page script of a modeler's Orca test page (`e2e/webview/orca-test.ts`): the custom editor
 * inside the Orca stub, which stands in for Orca's editor tab and frame, and its parts on `window`
 * for the tests.
 */
export class OrcaEditorTestPage {
  readonly #options: OrcaEditorTestPageOptions;
  readonly #search: URLSearchParams;

  constructor(options: OrcaEditorTestPageOptions, search = location.search) {
    this.#options = options;
    this.#search = new URLSearchParams(search);
  }

  /** Runs the editor; resolves once its module is loaded, before its first import settled. */
  async start(): Promise<void> {
    // The stub must be in place before the editor runs: it opens Orca's session at once.
    installOrcaEditorStub({
      text: new TestPage(this.#options.documents, this.#search).requestedText(),
      colorScheme: this.#search.get(TEST_PAGE_PARAMETERS.theme) === "dark" ? "dark" : "light",
      readOnly: this.#search.has(TEST_PAGE_PARAMETERS.readOnly),
    });
    TestPage.publishOnWindow(await this.#options.loadEditor(), READY_FLAGS.orca);
  }
}
