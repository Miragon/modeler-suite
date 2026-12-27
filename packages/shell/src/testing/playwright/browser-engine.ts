import type { Page } from "playwright-core";

/**
 * What a spec that runs in Chromium and in WebKit (Safari's engine) sets up for the engine it runs
 * in: Playwright's `browserName` fixture names it.
 */
export class BrowserEngine {
  readonly #page: Page;
  readonly #browserName: string;

  constructor(page: Page, browserName: string) {
    this.#page = page;
    this.#browserName = browserName;
  }

  /**
   * Safari on macOS gives a clicked button no focus: the focus is on `<body>` when its click runs,
   * so a control that only hands on a focus it holds never hands anything on there. Chromium and
   * Playwright's WebKit on Linux, as in CI, focus the button. A capture `mousedown` keeps the
   * button from taking the focus and takes it off the element that held it, as Safari does, in
   * every engine.
   */
  async clickButtonsLikeSafari(): Promise<void> {
    await this.#page.addInitScript(() => {
      document.addEventListener(
        "mousedown",
        (event) => {
          if (!(event.target instanceof Element) || !event.target.closest("button")) return;
          event.preventDefault();
          (document.activeElement as HTMLElement | SVGElement | null)?.blur();
        },
        true,
      );
    });
  }

  /**
   * Chromium refuses a clipboard write without the permission. WebKit knows no such permission
   * (granting it throws) and allows a write during the click, as Safari does.
   */
  async allowClipboardWrite(): Promise<void> {
    if (this.#browserName === "chromium")
      await this.#page.context().grantPermissions(["clipboard-write"]);
  }
}
