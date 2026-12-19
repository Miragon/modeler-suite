import { expect, test } from "@playwright/test";
import { VsCodeWebviewPage, type PostedMessage } from "@miragon/modeler-shell/testing";
import { PNG_GROUND, pixelOf } from "../support/png.js";
import { shippedWebview } from "./support/webview.js";

/**
 * The webview's exports, which egon-core draws (`exportSVG()`, the story embedded) and the shell
 * turns into a PNG on the canvas ground. What the shell guarantees itself is covered by
 * shell-conformance.spec.ts, the document both ways by document-sync.spec.ts.
 */

function countOf(messages: readonly PostedMessage[], type: string): number {
  return messages.filter((message) => message.type === type).length;
}

test.describe("VS Code webview: exports", () => {
  test("the PNG export lies on the canvas ground, #F9F7F7, with no font fallback (guide §10.7)", async ({
    page,
  }) => {
    await new VsCodeWebviewPage(page).open();
    await new VsCodeWebviewPage(page).postFromHost({ type: "command", name: "exportPng" });

    const exported = await new VsCodeWebviewPage(page).waitForPosted("export");
    expect(exported).toMatchObject({ format: "png" });
    expect(exported).not.toHaveProperty("fontFallback");
    const png = Buffer.from(exported["data"] as string, "base64");
    expect(await pixelOf(page, png)).toEqual(PNG_GROUND);
  });

  test("the SVG export is egon-core's picture of the story, without the chrome", async ({
    page,
  }) => {
    await new VsCodeWebviewPage(page).open();
    await new VsCodeWebviewPage(page).postFromHost({ type: "command", name: "exportSvg" });

    const exported = await new VsCodeWebviewPage(page).waitForPosted("export");
    expect(exported).toMatchObject({ format: "svg" });
    const svg = String(exported["data"]);
    expect(svg).toContain("<svg");
    expect(svg).toContain("Moviegoer");
    expect(svg).not.toContain("NaN");
    expect(svg).not.toContain("djs-palette");
    expect(svg).not.toContain('role="application"');
  });

  test("the shipped bundle exports a PNG under its content security policy", async ({ page }) => {
    test.setTimeout(90_000);
    await shippedWebview.open(page, {
      size: { width: 1280, height: 900 },
      requested: { theme: "light" },
    });
    await new VsCodeWebviewPage(page).postFromHost({ type: "command", name: "exportPng" });

    const exported = await new VsCodeWebviewPage(page).waitForPosted("export");
    expect(exported).not.toHaveProperty("fontFallback");
    const png = Buffer.from(exported["data"] as string, "base64");
    expect(await pixelOf(page, png)).toEqual(PNG_GROUND);
    expect(await page.evaluate(() => window.__modelerShellVsCodeStub!.cspViolations())).toEqual([]);
    expect(await page.evaluate(() => window.__modelerShellVsCodeStub!.errors())).toEqual([]);
  });

  test("a PNG the browser cannot draw is reported with the app's own text, not the error's", async ({
    page,
  }) => {
    await new VsCodeWebviewPage(page).open();
    await page.evaluate(() => {
      HTMLCanvasElement.prototype.toBlob = (callback) => callback(null);
    });
    await new VsCodeWebviewPage(page).postFromHost({ type: "command", name: "exportPng" });

    const error = await new VsCodeWebviewPage(page).waitForPosted("error");
    expect(error["message"]).toBe(
      "Couldn't export the story as PNG. Try again, or export it as SVG.",
    );
    expect(countOf(await new VsCodeWebviewPage(page).posted(), "export")).toBe(0);
  });
});
