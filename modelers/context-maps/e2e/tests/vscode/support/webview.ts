import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import type { Appearance } from "@miragon/modeler-shell";
import { VsCodeWebviewPage } from "@miragon/modeler-shell/testing";
import { ShippedWebview } from "@miragon/modeler-shell/testing/webview-bundle";
import { contextMapsNotation } from "@miragon/context-maps-schema-model/notation";

const EXAMPLE_MAP = contextMapsNotation.exampleText;

const LIGHT: Appearance = { theme: "light" };
const WIDE = { width: 1280, height: 900 } as const;

export interface OpenOptions {
  size?: { width: number; height: number };
  requested?: Appearance;
  map?: "example" | "empty";
  /** Open from the start, as the webview state restores a legend the user left open. */
  legend?: "open";
  /** Run the extension's document plumbing in the page, so a test edits a real document. */
  host?: boolean;
}

/** Opens the webview as VS Code would and resolves once the first `init` import has settled. */
export async function openWebview(page: Page, options: OpenOptions = {}): Promise<void> {
  await new VsCodeWebviewPage(page).open({
    size: options.size ?? WIDE,
    requested: options.requested ?? LIGHT,
    document: options.map,
    host: options.host,
    state: options.legend === "open" ? { modelerShell: { legendOpen: true } } : undefined,
  });
}

/**
 * Makes the next PNG export lose its fonts: the faces are data: URLs, so nothing is fetched that a
 * test could block, but the shell serialises the SVG with the font rules in as its last step. The
 * serialiser breaks only after `saveSVG`, which needs it to draw the map, and only once, so every
 * later export of the page embeds its fonts again.
 */
export function failFontEmbeddingOfNextExport(page: Page): Promise<void> {
  return page.evaluate(() => {
    const diagram = window.modeler!.diagram;
    const originalSaveSVG = diagram.saveSVG;
    diagram.saveSVG = () => {
      diagram.saveSVG = originalSaveSVG;
      const saved = originalSaveSVG.call(diagram);
      const originalSerializeToString = XMLSerializer.prototype.serializeToString;
      XMLSerializer.prototype.serializeToString = () => {
        XMLSerializer.prototype.serializeToString = originalSerializeToString;
        throw new Error("the page cannot serialise the font faces");
      };
      return saved;
    };
  });
}

export interface PostedMessage {
  type: string;
  [key: string]: unknown;
}

/** Everything the webview posted to the extension host so far. */
export function postedMessages(page: Page): Promise<PostedMessage[]> {
  return page.evaluate(
    () => [...(window.__modelerShellVsCodeStub?.posted ?? [])] as PostedMessage[],
  );
}

/** Waits until the webview posted a message of `type` and returns the last one. */
export async function waitForPosted(page: Page, type: string): Promise<PostedMessage> {
  await page.waitForFunction(
    (wanted) =>
      (window.__modelerShellVsCodeStub?.posted ?? []).some(
        (message) => (message as { type?: unknown }).type === wanted,
      ),
    type,
  );
  const messages = await postedMessages(page);
  return messages.filter((message) => message.type === type).at(-1)!;
}

/** Delivers a host message the way VS Code does: a `message` event on the webview's window. */
export async function postFromHost(page: Page, message: PostedMessage): Promise<void> {
  await page.evaluate((data) => window.postMessage(data, "*"), message);
}

/** A text the parser rejects, as a peer leaves the file while typing. */
export const INVALID_MAP = '{ "version": 1, "title": "Broken", "contexts": [';

const appsVscode = fileURLToPath(new URL("../../../../apps/vscode", import.meta.url));
/**
 * The shipped webview as VS Code loads it, for the shell kit's `csp` case: apps/vscode built for
 * production once per worker, the example map handed over through `init` as the extension does.
 */
export const shippedWebview = new ShippedWebview({
  app: appsVscode,
  build: ["esbuild.config.mjs", "--production"],
  title: "Context Maps Diagram",
  themes: contextMapsNotation.themes,
  text: EXAMPLE_MAP,
});
