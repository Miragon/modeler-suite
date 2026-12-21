import { afterEach, describe, expect, it } from "vitest";
import { createAxisLabelsPopover } from "../../src/index.js";
import { inputMethod, pressKey } from "./support/input-method.js";
import { MenuHosts, chromeOf, popoverPanel } from "./support/menu-hosts.js";
import "../../src/assets/wardley.css";

const hosts = new MenuHosts();
const mount = () => hosts.mount();
const keep = <T extends { destroy(): void }>(handle: T): T => hosts.keep(handle);

afterEach(() => hosts.destroyAll());

describe("the x-axis labels popover", () => {
  it("previews typed stage names and commits one edit when done", async () => {
    const target = await mount();
    const popover = keep(createAxisLabelsPopover(chromeOf(target), target.modeler));
    popover.open();
    const panel = popoverPanel(target, "wardley-axis-labels");
    expect(document.getElementById(panel.getAttribute("aria-labelledby")!)?.textContent).toBe(
      "X-axis labels",
    );
    const [first] = panel.querySelectorAll<HTMLInputElement>("input");
    expect(document.activeElement).toBe(first);
    first!.value = "Idea";
    first!.dispatchEvent(new Event("input"));
    const axisText = [...target.root.querySelectorAll(".layer-wardley-axes text")].map((text) =>
      text.textContent?.toLowerCase(),
    );
    expect(axisText).toContain("idea");
    expect(target.modeler.canUndo()).toBe(false);

    first!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(popover.isOpen()).toBe(false);
    expect(target.modeler.exportDSL()).toContain("evolution Idea->");
    target.modeler.undo();
    expect(target.modeler.exportDSL()).not.toContain("evolution Idea->");
  });

  it("closes on a click outside, keeping the typed names", async () => {
    const target = await mount();
    const popover = keep(createAxisLabelsPopover(chromeOf(target), target.modeler));
    popover.open();
    const [first] = popoverPanel(target, "wardley-axis-labels").querySelectorAll<HTMLInputElement>(
      "input",
    );
    first!.value = "Idea";
    first!.dispatchEvent(new Event("input"));
    document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    expect(popover.isOpen()).toBe(false);
    expect(target.modeler.exportDSL()).toContain("evolution Idea->");
  });

  it("leaves Enter and Escape to an input method that composes a name, then applies on Enter (#371)", async () => {
    const target = await mount();
    const popover = keep(createAxisLabelsPopover(chromeOf(target), target.modeler));
    popover.open();
    const [first] = popoverPanel(target, "wardley-axis-labels").querySelectorAll<HTMLInputElement>(
      "input",
    );
    first!.value = "";
    await inputMethod.compose("きげん");
    await inputMethod.press("Enter");
    await inputMethod.press("Escape");
    expect(popover.isOpen()).toBe(true);
    expect(first!.value).toBe("きげん");

    await inputMethod.confirm("起源");
    // Safari sends the keys that confirm or cancel a candidate after compositionend.
    pressKey(first!, { key: "Enter", keyCode: 229 });
    pressKey(first!, { key: "Escape", keyCode: 229 });
    expect(popover.isOpen()).toBe(true);
    expect(document.activeElement).toBe(first);
    expect(first!.value).toBe("起源");
    expect(target.modeler.canUndo()).toBe(false);

    await inputMethod.press("Enter");
    expect(popover.isOpen()).toBe(false);
    expect(target.modeler.exportDSL()).toContain("evolution 起源->");
  });
});
