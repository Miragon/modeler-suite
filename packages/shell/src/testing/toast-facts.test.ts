import { describe, expect, it } from "vitest";
import { buildWebShell, clearWebPage, useSerializingPage } from "../../test/support/probe-page.js";
import { PageProbes } from "./page-tools.js";
import { ToastProbes } from "./toast-facts.js";
import { KitPage } from "./kit-page.js";

describe("ToastProbes in the web app", () => {
  const page = useSerializingPage(clearWebPage);

  it("reads the toast stack, its toasts and their buttons, and toasts outside it", async () => {
    buildWebShell();
    const facts = await KitPage.of(page).inPage(ToastProbes.toastsProbe, { root: ".cd-shell" });
    expect(facts?.stack).toEqual({
      visible: true,
      box: { left: 400, top: 790, width: 480, height: 98 },
      popover: "manual",
      popoverOpen: false,
    });
    expect(
      facts?.toasts.map((toast) => [
        toast.text,
        toast.role,
        toast.status,
        toast.buttons.map((button) => button.name),
      ]),
    ).toEqual([
      ["Link copiedUndo", null, "success", ["Undo", "Close"]],
      ["Couldn't open it.", "alert", "danger", ["Close"]],
    ]);
    expect(facts?.live).toEqual([
      { role: "status", live: "polite", text: "Link copied" },
      { role: "alert", live: "assertive", text: "" },
    ]);
    expect(facts?.toasts[0]?.buttons[0]?.text).toBe("Undo");
    expect(facts?.strays).toEqual(["div.cd-shell-toast"]);
    await expect(
      KitPage.of(page).inPage(ToastProbes.focusToastButtonProbe, {
        root: ".cd-shell",
        text: "Link copied",
        name: "Close",
      }),
    ).resolves.toBe(true);
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Close");
    await expect(
      KitPage.of(page).inPage(ToastProbes.focusToastButtonProbe, {
        root: ".cd-shell",
        text: "Nothing",
        name: "Close",
      }),
    ).resolves.toBe(false);
    await expect(
      KitPage.of(page).inPage(ToastProbes.toastsProbe, { root: ".nothing" }),
    ).resolves.toBeNull();
  });

  it("records the stack's popover toggles and opens a modal stand-in", async () => {
    const root = buildWebShell();
    await expect(
      KitPage.of(page).inPage(ToastProbes.watchToastStackProbe, { root: ".cd-shell" }),
    ).resolves.toBe(true);
    const stack = root.querySelector('[data-chrome="toasts"]')!;
    for (const newState of ["closed", "open"]) {
      const event = new Event("beforetoggle");
      Object.defineProperty(event, "newState", { value: newState });
      stack.dispatchEvent(event);
    }
    await expect(
      KitPage.of(page).inPage(ToastProbes.toastStackTogglesProbe, { root: ".cd-shell" }),
    ).resolves.toEqual({
      toggles: ["closed", "open"],
      open: false,
    });
    const modal = await KitPage.of(page).inPage(ToastProbes.showModalProbe, null);
    const dialog = document.querySelector<HTMLDialogElement>(
      'dialog[data-modeler-shell-conformance="show-modal"]',
    );
    expect(typeof modal).toBe("boolean");
    expect(dialog?.open).toBe(true);
    await KitPage.of(page).inPage(PageProbes.removeInjectedProbe, null);
    expect(document.querySelector("dialog")).toBeNull();
    await expect(
      KitPage.of(page).inPage(ToastProbes.watchToastStackProbe, { root: ".nothing" }),
    ).resolves.toBe(false);
  });
});
