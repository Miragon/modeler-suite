import { expect, type Download, type Locator, type Page } from "@playwright/test";
import type { ShellHandle } from "@miragon/modeler-shell";
import type { DiagramJsConnection } from "@miragon/modeler-shell/diagram-js";
import { WebAppPage } from "@miragon/modeler-shell/testing";
import { DeflateLinkCodec } from "@miragon/modeler-shell/web";
import type { CollaborativeDomainStoryModeler } from "@miragon/domain-storytelling-renderer";

const shareLink = new DeflateLinkCodec();

/** The web app's parts (apps/webapp/src/main.ts), published once its first story is in place. */
interface DomainStorytellingApp {
  readonly ready: boolean;
  readonly shell: ShellHandle;
  readonly modeler: CollaborativeDomainStoryModeler;
  readonly connection: DiagramJsConnection;
  destroy(): void;
}

declare global {
  interface Window {
    __domainStorytellingApp?: DomainStorytellingApp;
  }
}

/** The web app's page object: its parts are `window.__domainStorytellingApp`. */
export function webApp(page: Page): WebAppPage {
  return new WebAppPage(page, { appHandle: "__domainStorytellingApp" });
}

export async function linkTo(text: string): Promise<string> {
  return `/${await shareLink.hashOf(text)}`;
}

export function exportText(page: Page): Promise<string> {
  return page.evaluate(() => window.__domainStorytellingApp!.modeler.exportText());
}

/** Opens the web app at `path` and waits until its first story is in place. */
export async function openApp(page: Page, path = "/"): Promise<void> {
  await page.goto(path);
  await webApp(page).waitUntilReady();
}

/** "Show example" on the start screen of a fresh visit. */
export async function openExample(page: Page): Promise<void> {
  const startScreen = webApp(page).startScreen();
  await startScreen.getByRole("button", { name: "Show example" }).click();
  await expect(startScreen).toBeHidden();
  await expect(shapes(page).first()).toBeVisible();
}

/** The shapes on the canvas. */
export function shapes(page: Page): Locator {
  return page.locator(".djs-shape[data-element-id]");
}

export function toast(page: Page, text: string | RegExp): Locator {
  return page.locator('[data-chrome="toasts"] .cd-shell-toast').filter({ hasText: text });
}

export function fileInput(page: Page): Locator {
  return page.locator('body > input[type="file"]');
}

export async function downloadBytes(download: Promise<Download>): Promise<Buffer> {
  const stream = await (await download).createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

export async function readDownload(download: Promise<Download>): Promise<string> {
  return (await downloadBytes(download)).toString("utf8");
}
