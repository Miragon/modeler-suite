import { describe, expect, it } from "vitest";
import {
  buildShell,
  clearShellPage,
  place,
  useSerializingPage,
} from "../../test/support/probe-page.js";
import { MediaProbes } from "./media-facts.js";
import { KitPage } from "./kit-page.js";

describe("MediaProbes in a page", () => {
  const page = useSerializingPage(clearShellPage);

  it("lists the motion computed styles set, in the root or in the whole document", async () => {
    const root = buildShell();
    root.querySelector<HTMLElement>('[data-chrome="zoom"]')!.style.cssText =
      "transition-property: opacity, transform; transition-duration: 0.001ms, 200ms";
    root.querySelector<HTMLElement>('[data-chrome="legend"]')!.style.cssText =
      "animation-name: slide; animation-duration: 0.25s";
    const outside = document.createElement("div");
    outside.className = "side-panel";
    outside.style.cssText = "transition-property: opacity; transition-duration: 150ms";
    document.body.append(outside);
    const scope = { root: ".cd-shell", thresholdMs: 0.01 };

    await expect(
      KitPage.of(page).inPage(MediaProbes.motionStylesProbe, { ...scope, wholeDocument: false }),
    ).resolves.toEqual([
      {
        description: 'section[data-chrome="legend"]',
        kind: "animation",
        name: "slide",
        durationMs: 250,
      },
      {
        description: 'div[data-chrome="zoom"]',
        kind: "transition",
        name: "transform",
        durationMs: 200,
      },
    ]);
    const whole = await KitPage.of(page).inPage(MediaProbes.motionStylesProbe, {
      ...scope,
      wholeDocument: true,
    });
    expect(whole?.map((record) => record.description)).toContain("div.side-panel");
    await expect(
      KitPage.of(page).inPage(MediaProbes.motionStylesProbe, {
        ...scope,
        root: ".nothing",
        wholeDocument: true,
      }),
    ).resolves.toBeNull();
  });

  it("records running animations and the canvas's views until the kit reads them", async () => {
    const root = buildShell();
    const svg = root.querySelector(".djs-container > svg")!;
    svg.innerHTML = '<g class="viewport" transform="matrix(1 0 0 1 0 0)"></g>';
    const scope = { root: ".cd-shell", wholeDocument: true, thresholdMs: 0.01 };
    const watching = await KitPage.of(page).inPage(MediaProbes.watchMotionProbe, scope);
    expect(watching).toBe(typeof document.getAnimations === "function");
    await expect(KitPage.of(page).inPage(MediaProbes.motionWatchProbe, null)).resolves.toEqual([]);

    await expect(
      KitPage.of(page).inPage(MediaProbes.watchViewProbe, { root: ".cd-shell" }),
    ).resolves.toBe(true);
    svg.querySelector("g")!.setAttribute("transform", "matrix(2 0 0 2 10 10)");
    await new Promise((resolve) => setTimeout(resolve, 50));
    await expect(KitPage.of(page).inPage(MediaProbes.viewWatchProbe, null)).resolves.toEqual([
      "matrix(1 0 0 1 0 0)",
      "matrix(2 0 0 2 10 10)",
    ]);
    await expect(KitPage.of(page).inPage(MediaProbes.viewWatchProbe, null)).resolves.toEqual([]);
    await expect(
      KitPage.of(page).inPage(MediaProbes.watchViewProbe, { root: ".nothing" }),
    ).resolves.toBe(false);
  });

  it("toggles VS Code's reduce motion on the host page's body", async () => {
    await KitPage.of(page).inPage(MediaProbes.hostReduceMotionProbe, true);
    expect(document.body.classList.contains("vscode-reduce-motion")).toBe(true);
    await KitPage.of(page).inPage(MediaProbes.hostReduceMotionProbe, false);
    expect(document.body.classList.contains("vscode-reduce-motion")).toBe(false);
  });

  it("reads borders, palette entries and the status bar under forced colours", async () => {
    const root = buildShell();
    root.querySelector<HTMLElement>('[data-chrome="zoom"]')!.style.cssText =
      "border: 1px solid rgb(0, 0, 0)";
    const lasso = root.querySelector<HTMLElement>('[data-action="lasso-tool"]')!;
    lasso.setAttribute("aria-pressed", "true");
    lasso.style.boxShadow = "rgb(5, 0, 73) 0px 0px 0px 2px inset";
    lasso.innerHTML = '<svg viewBox="0 0 20 20"></svg>';

    const facts = await KitPage.of(page).inPage(MediaProbes.forcedColorsProbe, {
      root: ".cd-shell",
    });
    expect(Object.keys(facts?.system ?? {})).toEqual([
      "canvas",
      "canvasText",
      "highlight",
      "buttonText",
    ]);
    expect(facts?.parts.map((part) => part.name)).toEqual(
      expect.arrayContaining(["menu", "palette", "zoom", "dropdown"]),
    );
    expect(facts?.parts.find((part) => part.name === "zoom")?.border.top).toEqual({
      width: 1,
      style: "solid",
      color: "rgb(0, 0, 0)",
    });
    expect(
      facts?.entries.map((entry) => [entry.action, entry.pressed, entry.icon?.kind ?? null]),
    ).toEqual([
      ["lasso-tool", true, "svg"],
      ["hand-tool", false, null],
    ]);
    expect(facts?.entries[0]?.boxShadow).toContain("inset");
    expect(facts?.statusBar).toBeNull();
    expect(root.querySelector("[data-modeler-shell-conformance]")).toBeNull();
    await expect(
      KitPage.of(page).inPage(MediaProbes.forcedColorsProbe, { root: ".nothing" }),
    ).resolves.toBeNull();
  });

  it("reads the focus ring of the focused element", async () => {
    const root = buildShell();
    const readout = root.querySelector<HTMLElement>('[data-zoom="actual"]')!;
    readout.style.cssText = "outline: 2px solid rgb(5, 0, 73)";
    readout.focus();
    await expect(
      KitPage.of(page).inPage(MediaProbes.focusRingProbe, { root: ".cd-shell" }),
    ).resolves.toEqual({
      focused: "button",
      inRoot: true,
      outline: { width: 2, style: "solid", color: "rgb(5, 0, 73)" },
    });
    readout.blur();
    await expect(
      KitPage.of(page).inPage(MediaProbes.focusRingProbe, { root: ".cd-shell" }),
    ).resolves.toEqual({
      focused: "<body>",
      inRoot: false,
      outline: { width: 0, style: "none", color: "" },
    });
  });

  it("finds a dialog's panel: the dialog, or the first child down that draws a border", async () => {
    const root = buildShell();
    root.insertAdjacentHTML(
      "beforeend",
      `<dialog open class="framed" style="border: 0"><div class="panel" style="border: 1px solid rgb(0, 0, 0)"><h2>Shortcuts</h2></div></dialog>
       <div role="dialog" class="own" style="border: 2px solid rgb(1, 2, 3)"></div>
       <div role="dialog" class="closed" hidden style="border: 1px solid rgb(0, 0, 0)"></div>`,
    );
    for (const selector of ["dialog", ".panel", ".own", ".closed"])
      place(root.querySelector(selector)!, 100, 100, 300, 200);

    const panels = await KitPage.of(page).inPage(MediaProbes.dialogPanelsProbe, {
      root: ".cd-shell",
      wholeDocument: false,
    });
    expect(panels.map((panel) => [panel.description, panel.border.top])).toEqual([
      ["div.panel", { width: 1, style: "solid", color: "rgb(0, 0, 0)" }],
      ["div.own", { width: 2, style: "solid", color: "rgb(1, 2, 3)" }],
    ]);
  });
});
