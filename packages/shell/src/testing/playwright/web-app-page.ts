import type { Locator, Page } from "playwright-core";
import { defaultMessages } from "../../core/index.js";
import { ShellPage } from "./shell-page.js";

export interface WebAppPageOptions {
  /**
   * The `window` property the web app publishes its parts on (`ready`, `shell`, `destroy()`), such
   * as `"__eventStormingApp"`.
   */
  readonly appHandle: string;
}

/** The parts a web app publishes on `window` for its tests, typed structurally. */
interface PublishedWebApp {
  readonly ready?: boolean;
  destroy?(): void;
}

/** A page object for a modeler's web app: its start, the start screen and the shell around it. */
export class WebAppPage extends ShellPage {
  readonly #appHandle: string;

  constructor(page: Page, { appHandle }: WebAppPageOptions) {
    super(page, `${appHandle}.shell`);
    this.#appHandle = appHandle;
  }

  /** Waits until the app has started: its first document (the link's, or none) is in place. */
  async waitUntilReady(): Promise<void> {
    await this.page.waitForFunction(
      (appHandle) =>
        (window as unknown as Record<string, PublishedWebApp | undefined>)[appHandle]?.ready ===
        true,
      this.#appHandle,
    );
  }

  /** The start screen's card, the shell's empty state. */
  startScreen(): Locator {
    return this.page.locator('[data-chrome="empty-state"]');
  }

  /** Leaves the start screen with its "New diagram" and waits until the card is gone. */
  async startNewDiagram(): Promise<void> {
    await this.startScreen().getByRole("button", { name: defaultMessages.newDiagram }).click();
    await this.startScreen().waitFor({ state: "hidden" });
  }

  /**
   * Every later load of the page starts without a stored preference (mode, captions, legend), as a
   * first visit does: the page's storage is cleared before its scripts run.
   */
  async forgetStoredPreferences(): Promise<void> {
    await this.page.addInitScript(() => {
      try {
        localStorage.clear();
      } catch {
        // A blocked storage holds no preference either.
      }
    });
  }

  /** The kit's `destroy`: the web app's own teardown. */
  async destroy(): Promise<void> {
    await this.page.evaluate((appHandle) => {
      (window as unknown as Record<string, PublishedWebApp | undefined>)[appHandle]?.destroy?.();
    }, this.#appHandle);
  }
}
