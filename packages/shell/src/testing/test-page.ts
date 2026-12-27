/*
 * What a modeler's test page and the page objects that open it agree on: the search parameters,
 * the documents by name, and the parts the page publishes on `window` for the tests.
 */

/** The search parameters of a test page: the page objects write them, the page fixtures read them. */
export const TEST_PAGE_PARAMETERS = {
  /** One of the page's documents by name; without it the page opens `example`. */
  document: "document",
  /** A document text of the test's own, instead of a named document. */
  text: "text",
  /** VS Code: the extension's document plumbing runs in the page as well. */
  host: "host",
  /** VS Code: what `getState()` returns at first, as JSON. */
  state: "state",
  /** Orca: the tab opens read-only. */
  readOnly: "readOnly",
  /** Orca: the mode of Orca's window, `light` or `dark`. */
  theme: "theme",
} as const;

/** The `window` flag a test page sets once the editor's first import settled. */
export const READY_FLAGS = { vsCode: "webviewReady", orca: "editorReady" } as const;

/** A test page's documents by name; `example` is the one it opens without `document`. */
export type TestDocuments = Readonly<Record<string, string>> & { readonly example: string };

/**
 * What a stub's test page reads from its address and publishes on its window.
 */
export class TestPage {
  constructor(
    private readonly documents: TestDocuments,
    private readonly search: URLSearchParams,
  ) {}

  /** The text the search asks for: its own text, a named document, or the example. */
  requestedText(): string {
    const named = this.documents[this.search.get(TEST_PAGE_PARAMETERS.document) ?? "example"];
    return this.search.get(TEST_PAGE_PARAMETERS.text) ?? named ?? this.documents.example;
  }

  /**
   * Publishes the editor's parts as `window.shell`, `window.modeler` and `window.connection` and sets
   * `window[readyFlag]` once its first import settled. Only the test page does: the shipped bundle
   * publishes nothing on `window`.
   */
  static publishOnWindow(editor: PublishedEditor, readyFlag: string): void {
    Object.assign(window, {
      shell: editor.shell,
      modeler: editor.modeler,
      connection: editor.connection,
    });
    void editor.ready.then(() => {
      Object.assign(window, { [readyFlag]: true });
    });
  }
}

/**
 * What a webview or editor module exports for its test page: the parts the tests drive, and
 * `ready`, resolved once the first import of a document settled, valid or not.
 */
export interface PublishedEditor {
  readonly shell: unknown;
  readonly modeler: unknown;
  readonly connection: unknown;
  readonly ready: Promise<unknown>;
}
