import { join } from "node:path";
import type { Page } from "playwright-core";
import type { OpenContext } from "../harness.js";
import { openOrcaEditorBundle, type OrcaEditorBundleOptions } from "../orca-editor-bundle.js";
import { ProductionBuild } from "./production-build.js";

export interface ShippedOrcaEditorOptions extends Omit<
  OrcaEditorBundleOptions,
  "plugin" | "colorScheme"
> {
  /** The Orca app's folder (`apps/orca`); its build lands in its `plugin` folder. */
  readonly app: string;
  /** The Node arguments that build the plugin in `app`. */
  readonly build: readonly string[];
  /** What the canvas draws once the document is in, as a CSS selector; default a diagram-js shape. */
  readonly drawn?: string | undefined;
}

/**
 * The kit's `csp.open` for Orca: the built plugin as Orca's isolated frame loads it, built once per
 * worker, its editor under Orca's frame policy with the Orca stub holding `text`.
 */
export class ShippedOrcaEditor {
  readonly #build: ProductionBuild;
  readonly #bundle: Omit<OrcaEditorBundleOptions, "colorScheme">;
  readonly #drawn: string;

  constructor({ app, build, drawn, ...bundle }: ShippedOrcaEditorOptions) {
    this.#build = new ProductionBuild(app, build);
    this.#bundle = { ...bundle, plugin: join(app, "plugin") };
    this.#drawn = drawn ?? ".cd-shell-canvas .djs-shape";
  }

  async open(page: Page, { size, requested }: OpenContext): Promise<void> {
    await this.#build.ready();
    await page.setViewportSize(size);
    await openOrcaEditorBundle(page, { ...this.#bundle, colorScheme: requested.theme });
    await page.locator(this.#drawn).first().waitFor();
  }
}
