import { describe, expect, it } from "vitest";
import { buildShell, clearShellPage, useSerializingPage } from "../../test/support/probe-page.js";
import { PageProbes } from "./page-tools.js";
import { KitPage } from "./kit-page.js";

describe("PageProbes in a page", () => {
  const page = useSerializingPage(clearShellPage);

  it("records keys on document and window, without modifiers, and reads the readout", async () => {
    buildShell();
    // registered before the kit's recorders, like the shell's own document listener
    const stopMinus = (event: Event) => {
      if ((event as KeyboardEvent).key !== "-") return;
      event.preventDefault();
      event.stopPropagation();
    };
    document.addEventListener("keydown", stopMinus);
    await KitPage.of(page).settle();
    await KitPage.of(page).inPage(PageProbes.clearKeysProbe, null);
    for (const [key, code] of [
      ["Control", "ControlLeft"],
      ["=", "Equal"],
      ["-", "Minus"],
    ] as const) {
      document.body.dispatchEvent(
        new KeyboardEvent("keydown", { key, code, ctrlKey: true, bubbles: true, cancelable: true }),
      );
    }
    const facts = await KitPage.of(page).inPage(PageProbes.afterPressProbe, { root: ".cd-shell" });
    document.removeEventListener("keydown", stopMinus);
    expect(facts.zoom).toBe(86);
    expect(facts.keys).toEqual([
      {
        key: "=",
        code: "Equal",
        ctrlKey: true,
        metaKey: false,
        shiftKey: false,
        altKey: false,
        defaultPrevented: false,
      },
    ]);
    expect(facts.documentKeys.map((key) => [key.key, key.defaultPrevented])).toEqual([
      ["=", false],
      ["-", true],
    ]);
    await expect(
      KitPage.of(page).inPage(PageProbes.afterPressProbe, { root: ".cd-shell" }),
    ).resolves.toEqual({
      zoom: 86,
      keys: [],
      documentKeys: [],
    });
  });

  it("injects stand-ins and canvas bindings and removes them again", async () => {
    const root = buildShell();
    await expect(
      KitPage.of(page).inPage(PageProbes.injectProbe, { root: ".cd-shell", kind: "modal" }),
    ).resolves.toBe(true);
    const modal = root.querySelector('[data-modeler-shell-conformance="modal"]')!;
    expect(modal.getAttribute("role")).toBe("dialog");
    expect(modal.getAttribute("aria-modal")).toBe("true");
    expect(document.activeElement).toBe(modal);
    await expect(
      KitPage.of(page).inPage(PageProbes.canvasHandlesProbe, { root: ".cd-shell", key: "F9" }),
    ).resolves.toBe(true);
    const event = new KeyboardEvent("keydown", { key: "F9", cancelable: true });
    root.querySelector("svg")!.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    await KitPage.of(page).inPage(PageProbes.removeInjectedProbe, null);
    expect(root.querySelector("[data-modeler-shell-conformance]")).toBeNull();
    const later = new KeyboardEvent("keydown", { key: "F9", cancelable: true });
    root.querySelector("svg")!.dispatchEvent(later);
    expect(later.defaultPrevented).toBe(false);
  });

  it("injects a Monaco editor stand-in and, without EditContext, no EditContext one", async () => {
    const root = buildShell();
    await expect(
      KitPage.of(page).inPage(PageProbes.injectProbe, { root: ".cd-shell", kind: "monaco" }),
    ).resolves.toBe(true);
    const monaco = root.querySelector('[data-modeler-shell-conformance="monaco"]')!;
    expect(monaco.className).toBe("monaco-editor");
    expect(document.activeElement?.parentElement).toBe(monaco);
    await KitPage.of(page).inPage(PageProbes.removeInjectedProbe, null);
    // happy-dom has no EditContext, as Firefox and WebKit
    await expect(KitPage.of(page).inPage(PageProbes.editContextProbe, null)).resolves.toBe(false);
    await expect(
      KitPage.of(page).inPage(PageProbes.injectProbe, { root: ".cd-shell", kind: "editcontext" }),
    ).resolves.toBe(false);
    expect(root.querySelector("[data-modeler-shell-conformance]")).toBeNull();
  });

  it("acts on a control and the canvas without moving the focus", async () => {
    const root = buildShell();
    const svg = root.querySelector("svg")!;
    const field = document.createElement("textarea");
    root.querySelector(".djs-container")!.append(field);
    field.focus();
    const clicks: number[] = [];
    root.querySelector('[data-zoom="fit"]')!.addEventListener("click", (event) => {
      clicks.push((event as MouseEvent).detail);
    });
    const keys: string[] = [];
    svg.addEventListener("keydown", (event) => {
      const key = event as KeyboardEvent;
      keys.push(`${key.ctrlKey ? "Control+" : ""}${key.shiftKey ? "Shift+" : ""}${key.code}`);
    });
    await expect(
      KitPage.of(page).inPage(PageProbes.scriptedClickProbe, {
        root: ".cd-shell",
        selector: '[data-zoom="fit"]',
      }),
    ).resolves.toBe(true);
    await expect(
      KitPage.of(page).inPage(PageProbes.canvasKeyProbe, {
        root: ".cd-shell",
        key: { key: "0", code: "Digit0", ctrlKey: true },
      }),
    ).resolves.toBe(true);
    await expect(
      KitPage.of(page).inPage(PageProbes.canvasKeyProbe, {
        root: ".cd-shell",
        key: { key: "!", code: "Digit1", shiftKey: true },
      }),
    ).resolves.toBe(true);
    expect(clicks).toEqual([0]);
    expect(keys).toEqual(["Control+Digit0", "Shift+Digit1"]);
    expect(document.activeElement).toBe(field);
    await expect(
      KitPage.of(page).inPage(PageProbes.scriptedClickProbe, {
        root: ".cd-shell",
        selector: '[data-zoom="none"]',
      }),
    ).resolves.toBe(false);
    await expect(
      KitPage.of(page).inPage(PageProbes.canvasKeyProbe, {
        root: ".nothing",
        key: { key: "0", code: "Digit0" },
      }),
    ).resolves.toBe(false);
  });

  it("remembers the root before destroy and lists what is left afterwards", async () => {
    const root = buildShell();
    await expect(
      KitPage.of(page).inPage(PageProbes.armCleanupProbe, { root: ".cd-shell" }),
    ).resolves.toBe(true);
    root.className = "";
    root.innerHTML = '<div class="cd-shell-tooltip"></div>';
    window.dispatchEvent(new ErrorEvent("error", { message: "boom" }));
    await expect(KitPage.of(page).inPage(PageProbes.leftoverProbe, null)).resolves.toEqual({
      classedElements: ["div.cd-shell-tooltip"],
      documentClasses: [],
      chromeElements: [],
      rootClasses: [],
      rootAttributes: ["class", "data-palette", "data-legend", "data-problems", "style"],
      errors: ["boom"],
    });
  });
});
