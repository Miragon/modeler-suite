import { modelerPlaywrightConfig } from "../../../tooling/playwright.mjs";

/**
 * The suite's projects come from the preset. In WebKit run the web app's Share and focus hand-back
 * specs: Share writes a ClipboardItem whose value is a promise inside the click, because Safari
 * drops the user activation at the first `await`; and Safari gives a clicked button no focus, so a
 * control has to hand the focus to the canvas without having held it.
 */
export default modelerPlaywrightConfig({
  ports: { webapp: 5181, webview: 5191 },
  webappScript: "dev",
  webkitSpecs: ["webapp-share.spec.ts", "webapp-focus-hand-back.spec.ts"],
});
