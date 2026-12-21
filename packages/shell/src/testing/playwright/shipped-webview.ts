import { join } from "node:path";
import type { Page } from "playwright-core";
import type { OpenContext } from "../harness.js";
import { openWebviewBundle, type WebviewBundleOptions } from "../webview-bundle.js";
import { ProductionBuild } from "./production-build.js";
import { VsCodeWebviewPage } from "./vscode-webview-page.js";

export interface ShippedWebviewOptions extends Omit<WebviewBundleOptions, "dist" | "requested"> {
  /** The extension's folder (`apps/vscode`); its production build lands in its `dist`. */
  readonly app: string;
  /** The Node arguments that build the extension for production in `app`. */
  readonly build: readonly string[];
  /** The document the extension hands the webview through `init`. */
  readonly text: string;
  /** What the canvas draws once the document is in, as a CSS selector; default a diagram-js shape. */
  readonly drawn?: string | undefined;
}

/**
 * The kit's `csp.open` for VS Code: the shipped webview as VS Code loads it, built for production
 * once per worker, its bundle behind `renderWebviewHtml`'s document and CSP with the VS Code stub,
 * and the document handed over through `init` as the extension does.
 */
export class ShippedWebview {
  readonly #build: ProductionBuild;
  readonly #bundle: Omit<WebviewBundleOptions, "requested">;
  readonly #text: string;
  readonly #drawn: string;

  constructor({ app, build, text, drawn, ...bundle }: ShippedWebviewOptions) {
    this.#build = new ProductionBuild(app, build);
    this.#bundle = { ...bundle, dist: join(app, "dist") };
    this.#text = text;
    this.#drawn = drawn ?? ".cd-shell-canvas .djs-shape";
  }

  async open(page: Page, { size, requested }: OpenContext): Promise<void> {
    await this.#build.ready();
    await page.setViewportSize(size);
    await openWebviewBundle(page, { ...this.#bundle, requested });
    const webview = new VsCodeWebviewPage(page);
    await webview.waitForPosted("ready");
    await webview.postFromHost({ type: "init", text: this.#text });
    await page.locator(this.#drawn).first().waitFor();
  }
}
