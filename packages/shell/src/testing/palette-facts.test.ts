import { describe, expect, it } from "vitest";
import { buildShell, clearShellPage, useSerializingPage } from "../../test/support/probe-page.js";
import { PaletteProbes } from "./palette-facts.js";
import { KitPage } from "./kit-page.js";

describe("PaletteProbes in a page", () => {
  const page = useSerializingPage(clearShellPage);

  it("reads the palette's entries and colours", async () => {
    const root = buildShell();
    root.style.setProperty("--cd-ui-grund", "rgb(249, 247, 247)");
    root.style.setProperty("--cd-ui-text", "rgb(29, 29, 29)");
    const lasso = root.querySelector<HTMLElement>('[data-action="lasso-tool"]')!;
    lasso.setAttribute("aria-pressed", "true");
    lasso.innerHTML = '<svg viewBox="0 0 20 20"></svg>';

    await expect(
      KitPage.of(page).inPage(PaletteProbes.paletteEntriesProbe, { root: ".cd-shell" }),
    ).resolves.toEqual([
      {
        action: "lasso-tool",
        group: "tools",
        pressed: true,
        disabled: false,
        client: { x: 341, y: 125 },
      },
      {
        action: "hand-tool",
        group: "tools",
        pressed: false,
        disabled: false,
        client: { x: 375, y: 125 },
      },
    ]);
    const colors = await KitPage.of(page).inPage(PaletteProbes.paletteColorProbe, {
      root: ".cd-shell",
    });
    expect(
      colors?.entries.map((entry) => [entry.action, entry.pressed, entry.icon?.kind ?? null]),
    ).toEqual([
      ["lasso-tool", true, "svg"],
      ["hand-tool", false, null],
    ]);
    expect(Object.keys(colors?.roles ?? {})).toEqual(["text", "interaktion", "textLeise"]);
    expect(root.querySelector("[data-modeler-shell-conformance]")).toBeNull();
  });
});
