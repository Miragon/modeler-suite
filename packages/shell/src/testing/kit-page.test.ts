import { describe, expect, it } from "vitest";
import { buildShell, clearShellPage, useSerializingPage } from "../../test/support/probe-page.js";
import { ShellProbes } from "./facts.js";
import { PaletteProbes } from "./palette-facts.js";
import { KitPage } from "./kit-page.js";

describe("KitPage in a page", () => {
  const page = useSerializingPage(clearShellPage);

  it("finds, focuses and reads controls", async () => {
    buildShell();
    await expect(KitPage.of(page).findTarget(".cd-shell", "zoom-in")).resolves.toEqual({
      client: { x: 41 + 630 + 16, y: 41 + 652 + 16 },
      box: { left: 630, top: 652, width: 32, height: 32 },
      label: "Zoom in",
    });
    await expect(KitPage.of(page).focusTarget(".cd-shell", "palette-tab-stop")).resolves.toBe(
      "div.entry",
    );
    await expect(
      KitPage.of(page).inPage(PaletteProbes.paletteFocusProbe, { root: ".cd-shell" }),
    ).resolves.toEqual({
      entries: ["lasso-tool", "hand-tool"],
      tabStops: ["lasso-tool"],
      active: "lasso-tool",
    });
    await expect(KitPage.of(page).findOverlay(".cd-shell", "menu")).resolves.toMatchObject({
      box: { left: 12, top: 60, width: 248, height: 200 },
      count: 1,
      id: "m1",
    });
    await expect(KitPage.of(page).findOverlay(".cd-shell", "tooltip")).resolves.toBeNull();
    const zoomButtons = await KitPage.of(page).inPage(ShellProbes.zoomButtonsProbe, {
      root: ".cd-shell",
    });
    expect(Object.keys(zoomButtons)).toEqual(["out", "actual", "in", "fit"]);
  });
});
