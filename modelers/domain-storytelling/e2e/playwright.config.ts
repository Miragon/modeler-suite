import { modelerPlaywrightConfig } from "../../../tooling/playwright.mjs";

/**
 * The suite's projects come from the preset; the modeler has no Orca editor yet. In WebKit run the
 * web app's Share, focus hand-back and replay specs: Share writes a ClipboardItem whose value is a
 * promise inside the click, because Safari drops the user activation at the first `await`; and
 * Safari gives a clicked button no focus, so a control has to hand the focus to the canvas without
 * having held it, and the replay's bar has to give a clicked button the focus its keys need.
 */
export default modelerPlaywrightConfig({
  ports: { webapp: 5185, webview: 5195 },
  webappScript: "dev",
  orca: false,
  webkitSpecs: ["webapp-share.spec.ts", "webapp-focus-hand-back.spec.ts", "webapp-replay.spec.ts"],
});
