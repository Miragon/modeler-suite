import { afterEach, describe, expect, it } from "vitest";
import { type Modeler, createTitleDialog, type WardleyReadOnly } from "../../src/index.js";
import { inputMethod, typeKey } from "./support/input-method.js";
import { MenuHosts, chromeOf } from "./support/menu-hosts.js";
import "../../src/assets/wardley.css";

const hosts = new MenuHosts();
const mount = () => hosts.mount();
const keep = <T extends { destroy(): void }>(handle: T): T => hosts.keep(handle);

afterEach(() => hosts.destroyAll());

describe("the map title dialog", () => {
  function titleOf(target: Modeler): string | undefined {
    return target.exportMap().config.title;
  }
  function undoDepth(target: Modeler): number {
    let depth = 0;
    while (target.canUndo()) {
      target.undo();
      depth += 1;
    }
    for (let step = 0; step < depth; step++) target.redo();
    return depth;
  }

  async function opened() {
    const target = await mount();
    const dialog = keep(createTitleDialog(chromeOf(target), target.modeler));
    target.trigger.focus();
    dialog.open();
    const element = target.root.querySelector<HTMLDialogElement>("dialog.wardley-title-dialog")!;
    const field = element.querySelector<HTMLInputElement>("input")!;
    return { target, dialog, element, field };
  }

  it("is a modal dialog with the title selected in its field (guide §8)", async () => {
    const { element, field } = await opened();
    expect(element.matches(":modal")).toBe(true);
    expect(document.getElementById(element.getAttribute("aria-labelledby")!)?.textContent).toBe(
      "Map title",
    );
    expect(document.activeElement).toBe(field);
    expect(field.value).toBe("Menu");
    expect([field.selectionStart, field.selectionEnd]).toEqual([0, 4]);
    expect(field.labels?.[0]?.textContent).toBe("Title");
    const buttons = [
      ...element.querySelectorAll<HTMLButtonElement>(".wardley-dialog-footer button"),
    ];
    expect(buttons.map((button) => [button.textContent, button.dataset["variant"]])).toEqual([
      ["Cancel", "secondary"],
      ["Apply", "primary"],
    ]);
  });

  it("applies the trimmed title as one undo step and gives the focus back", async () => {
    const { target, element, field } = await opened();
    field.value = "  Payments   platform ";
    element.querySelector<HTMLFormElement>("form")!.requestSubmit();
    expect(element.open).toBe(false);
    expect(titleOf(target.modeler)).toBe("Payments platform");
    expect(undoDepth(target.modeler)).toBe(1);
    expect(document.activeElement).toBe(target.trigger);
  });

  it("writes nothing for an unchanged title or on Cancel", async () => {
    const { target, dialog, element, field } = await opened();
    element.querySelector<HTMLFormElement>("form")!.requestSubmit();
    expect(target.modeler.canUndo()).toBe(false);

    dialog.open();
    expect(field.value).toBe("Menu");
    field.value = "Discarded";
    element.querySelector<HTMLButtonElement>('[data-variant="secondary"]')!.click();
    expect(element.open).toBe(false);
    expect(titleOf(target.modeler)).toBe("Menu");
    expect(target.modeler.canUndo()).toBe(false);
  });

  it("closes without writing once the canvas turns read-only", async () => {
    const { target, element, field } = await opened();
    field.value = "Locked";
    target.modeler.get<WardleyReadOnly>("wardleyReadOnly").setReadOnly(true);
    expect(element.open).toBe(false);
    expect(titleOf(target.modeler)).toBe("Menu");
  });

  it("leaves Enter and Escape to an input method that composes the title, then applies on Enter (#403)", async () => {
    const { target, element, field } = await opened();
    field.value = "";
    await inputMethod.compose("ちず");
    await inputMethod.press("Enter");
    await inputMethod.press("Escape");
    expect(element.open).toBe(true);
    expect(field.value).toBe("ちず");

    await inputMethod.confirm("地図");
    // Chromium follows Safari's confirming Enter with the keypress that submits the form.
    await inputMethod.keyAfterComposition("Enter");
    await inputMethod.keyAfterComposition("Escape");
    expect(element.open).toBe(true);
    expect(document.activeElement).toBe(field);
    expect(field.value).toBe("地図");
    expect(target.modeler.canUndo()).toBe(false);

    await typeKey("Enter");
    expect(element.open).toBe(false);
    expect(titleOf(target.modeler)).toBe("地図");
    expect(undoDepth(target.modeler)).toBe(1);
  });

  it("still closes without writing on an Escape after the composition", async () => {
    const { target, element, field } = await opened();
    field.value = "";
    await inputMethod.compose("ちず");
    await inputMethod.confirm("地図");

    await typeKey("Escape");
    expect(element.open).toBe(false);
    expect(titleOf(target.modeler)).toBe("Menu");
    expect(target.modeler.canUndo()).toBe(false);
  });
});
