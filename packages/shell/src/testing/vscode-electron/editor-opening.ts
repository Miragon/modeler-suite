import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { screenshotFileName } from "./result.js";
import type { MenuOutcome, SessionRun, VsCodeSmokeContext } from "./smoke-session.js";
import type { VsCodeColorTheme } from "./themes.js";
import { POLL_INTERVAL_MS, Poll } from "./wait.js";
import type { WebviewErrorWatch } from "./webview-errors.js";
import { WebviewProbes } from "./webview.js";
import { Workbench } from "./workbench.js";

const REOPEN_INTERVAL_MS = 2_000;
const LOG_READ_INTERVAL_MS = 1_000;
/** How long the menu, or the canvas's first shape, may still take after the extension's webview threw. */
const UNCAUGHT_ERROR_GRACE_MS = 3_000;
/** Names the screenshot of a webview that never showed, next to the theme screenshots. */
const OPEN_FAILURE: VsCodeColorTheme = { id: "open-failure", name: "", kind: 1 };

/**
 * The open step's wait for the modeler's custom editor, with the errors its webview reports
 * meanwhile, and the words for an editor that never showed.
 */
export class EditorOpening {
  readonly #workbench: Workbench;
  readonly #run: SessionRun;
  readonly #errors: WebviewErrorWatch;

  constructor(workbench: Workbench, run: SessionRun, errors: WebviewErrorWatch) {
    this.#workbench = workbench;
    this.#run = run;
    this.#errors = errors;
  }

  /**
   * Waits for the shell's menu in the webview. A file VS Code opens at start can resolve before the
   * development extension's custom editor is registered (seen on the first start of a fresh
   * download): it then shows as text. The driver closes it and opens it again from the Explorer,
   * where `workbench.editorAssociations` picks the custom editor once it is registered, and retries
   * until it is. Gives up at once when the extension failed to activate (its editor is then never
   * registered), and `UNCAUGHT_ERROR_GRACE_MS` after the extension's webview threw an uncaught error
   * while its menu is still missing.
   */
  async showCustomEditor(): Promise<MenuOutcome> {
    const { context } = this.#workbench;
    const menu = context.webview.locator('[data-chrome="menu"]');
    const deadline = performance.now() + this.#run.timeoutMs;
    let reopenedAt = Number.NEGATIVE_INFINITY;
    let logsReadAt = Number.NEGATIVE_INFINITY;
    while (performance.now() < deadline) {
      if (await menu.isVisible()) return "shown";
      const threwAt = this.#errors.uncaught.first[0]?.at;
      if (threwAt !== undefined && performance.now() - threwAt >= UNCAUGHT_ERROR_GRACE_MS) {
        return "threw";
      }
      if (performance.now() - logsReadAt > LOG_READ_INTERVAL_MS) {
        logsReadAt = performance.now();
        if ((await this.#workbench.activationFailures()).length > 0) return "missing";
      }
      const retry = performance.now() - reopenedAt > REOPEN_INTERVAL_MS;
      if (retry && (await context.page.evaluate(WebviewProbes.activeTextEditorProbe))) {
        reopenedAt = performance.now();
        await this.#reopenFromExplorer();
      }
      await Poll.delay(POLL_INTERVAL_MS);
    }
    return (await menu.isVisible()) ? "shown" : "missing";
  }

  /**
   * Runs `ready`, and fails `UNCAUGHT_ERROR_GRACE_MS` after the extension's webview threw an
   * uncaught error while the canvas still shows no shape: the modelers mount the shell's menu before
   * the document arrives, so a webview that throws while importing it passes `showCustomEditor` and
   * would leave `ready` waiting for `timeoutMs`. The grace also counts from the start of `ready`,
   * which gives an error thrown before the menu showed the same time to recover.
   */
  async readyUnlessThrown(ready: (context: VsCodeSmokeContext) => Promise<void>): Promise<void> {
    const workbench = this.#workbench;
    const errors = this.#errors;
    const startedAt = performance.now();
    let finished = false;
    const readied = ready(workbench.context).finally(() => {
      finished = true;
    });
    const abandoned = (async () => {
      while (!finished) {
        const threwAt = errors.uncaught.first[0]?.at;
        const since = threwAt === undefined ? undefined : Math.max(threwAt, startedAt);
        if (since !== undefined && performance.now() - since >= UNCAUGHT_ERROR_GRACE_MS) {
          const facts = await workbench.canvasFacts().catch(() => undefined);
          if (!finished && facts?.shapes === 0) {
            throw new Error(
              `the canvas shows no element of the fixture ${UNCAUGHT_ERROR_GRACE_MS / 1000} s after its webview threw`,
            );
          }
        }
        await Poll.delay(POLL_INTERVAL_MS);
      }
    })();
    await Promise.race([readied, abandoned]);
  }

  /**
   * Why the webview did not show: the extension's activation error from VS Code's extension host log,
   * or that its webview threw, which webview frames the workbench has (a run that never opened leaves
   * no other trace), a screenshot of the window when there is a `screenshotDir`, where VS Code's logs
   * are, and the uncaught and console errors of the webview with their stacks, which are in none of
   * VS Code's logs.
   */
  async openFailure(outcome: Exclude<MenuOutcome, "shown">): Promise<string> {
    const run = this.#run;
    const sources = await this.#workbench.context.page
      .evaluate(WebviewProbes.workbenchWebviewsProbe)
      .catch((): string[] => []);
    const id = run.extensionId?.toLowerCase();
    const own = id
      ? sources.filter((source) => source.toLowerCase().includes(`extensionid=${id}`))
      : sources;
    const screenshot = await this.#screenshot();
    const failed = await this.#workbench.activationFailures();
    const causes =
      failed.length > 0
        ? `: ${failed.join("; ")}`
        : outcome === "threw"
          ? `, still missing ${UNCAUGHT_ERROR_GRACE_MS / 1000} s after its webview threw`
          : "";
    const logs = run.options.keepTemporaryFiles
      ? `VS Code's logs are in ${join(run.paths.userDataDir, "logs")}`
      : "keepTemporaryFiles keeps VS Code's logs";
    return Workbench.withWebviewErrors(
      `the custom editor never showed the shell's menu${causes} ` +
        `(${sources.length} webview frames in the workbench, ${own.length} of ${run.extensionId ?? "the extension"}${screenshot}; ${logs})`,
      this.#errors,
    );
  }

  async #reopenFromExplorer(): Promise<void> {
    const { page, keys } = this.#workbench.context;
    const { fileName } = this.#run.options.fixture;
    this.#run.log(`open: VS Code shows ${fileName} as text, reopening it from the Explorer`);
    await page.keyboard.press(keys.close);
    await page
      .locator(".explorer-folders-view")
      .getByText(fileName, { exact: true })
      .first()
      .click();
  }

  /** `, screenshot <path>` of the window when there is a `screenshotDir` and the shot worked. */
  async #screenshot(): Promise<string> {
    const { screenshotDir } = this.#run.options;
    if (!screenshotDir) return "";
    await mkdir(screenshotDir, { recursive: true });
    const path = join(resolve(screenshotDir), screenshotFileName(this.#run.name, OPEN_FAILURE));
    return this.#workbench.context.page.screenshot({ path, scale: "css" }).then(
      () => `, screenshot ${path}`,
      () => "",
    );
  }
}
