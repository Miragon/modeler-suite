import type { Page } from "playwright-core";
import { ShellPage } from "./shell-page.js";

/** What a test page publishes on `window` (`VsCodeWebviewTestPage`, `OrcaEditorTestPage`). */
interface PublishedParts {
  shell?: { destroy(): void };
  modeler?: { destroy(): void; importText(text: string): Promise<unknown> };
  connection?: { destroy(): void };
}

/**
 * A page object for a modeler's editor on a test page of an IDE host: the parts the page publishes
 * on `window` and a document update from outside, which each host delivers its own way.
 */
export abstract class IdeEditorPage extends ShellPage {
  protected constructor(page: Page) {
    super(page, "shell");
  }

  /** The kit's `destroy`: connection, modeler and shell, in that order. */
  async destroy(): Promise<void> {
    await this.page.evaluate(() => {
      const parts = window as PublishedParts;
      parts.connection?.destroy();
      parts.modeler?.destroy();
      parts.shell?.destroy();
    });
  }

  /**
   * The kit's `show.invalid` for a modeler whose reader takes every text: the next import fails,
   * then the host hands the editor `text` as an outside change.
   */
  async failNextImport(text: string): Promise<void> {
    await this.page.evaluate(() => {
      const modeler = (window as PublishedParts).modeler;
      if (!modeler) throw new Error("the page publishes no modeler");
      const importText = modeler.importText.bind(modeler);
      modeler.importText = () => {
        modeler.importText = importText;
        return Promise.reject(new Error("not importable"));
      };
    });
    await this.deliverOutsideChange(text);
  }

  /** The document's text changed outside the editor: the host hands it on as it does. */
  protected abstract deliverOutsideChange(text: string): Promise<void>;
}
