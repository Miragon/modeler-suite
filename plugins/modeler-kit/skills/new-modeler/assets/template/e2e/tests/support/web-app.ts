import type { Page } from '@playwright/test';
import { WebAppPage } from '@miragon/modeler-shell/testing';
import { DeflateLinkCodec } from '@miragon/modeler-shell/web';
import { diagramNotation } from '@miragon/__NOTATION__-dsl/notation';

/** The web app's page object: it publishes its parts as `window.app` (apps/webapp/src/main.ts). */
export function webApp(page: Page): WebAppPage {
  return new WebAppPage(page, { appHandle: 'app' });
}

const shareLink = new DeflateLinkCodec();

/** Opens the web app on a share link of `text`, by default the example, once it is in place. */
export async function openLinked(page: Page, text = diagramNotation.exampleText): Promise<void> {
  await page.goto(`/${await shareLink.hashOf(text)}`);
  await webApp(page).waitUntilReady();
}
