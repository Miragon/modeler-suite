import { afterEach, describe, expect, it } from "vitest";
import {
  type Modeler,
  createMapSizePopover,
  type EvolutionGrid,
  type PopoverHandle,
  type WardleyReadOnly,
} from "../../src/index.js";
import { MenuHosts, chromeOf, popoverPanel, pressEscape } from "./support/menu-hosts.js";
import "../../src/assets/wardley.css";

const hosts = new MenuHosts();
const mount = () => hosts.mount();
const keep = <T extends { destroy(): void }>(handle: T): T => hosts.keep(handle);

afterEach(() => hosts.destroyAll());

function plotSize(target: Modeler) {
  return target.get<EvolutionGrid>("evolutionGrid").getPlotSize();
}

describe("the map size popover", () => {
  async function opened(): Promise<{
    target: Awaited<ReturnType<typeof mount>>;
    popover: PopoverHandle;
    panel: HTMLElement;
  }> {
    const target = await mount();
    const popover = keep(createMapSizePopover(chromeOf(target), target.modeler));
    popover.open();
    return { target, popover, panel: popoverPanel(target, "wardley-map-size") };
  }

  it("is a non-modal dialog at the dropdown place, labelled by its title (guide §5.4)", async () => {
    const { target, panel } = await opened();
    expect(panel.getAttribute("role")).toBe("dialog");
    expect(panel.hasAttribute("aria-modal")).toBe(false);
    expect(document.getElementById(panel.getAttribute("aria-labelledby")!)?.textContent).toBe(
      "Map size",
    );
    // Computed, not measured: the pop-in animation starts 4px higher.
    const style = getComputedStyle(panel);
    expect([style.position, style.top, style.left, style.width]).toEqual([
      "absolute",
      "60px",
      "12px",
      "320px",
    ]);
    expect(panel.offsetParent).toBe(target.root);
    expect(panel.contains(document.activeElement)).toBe(true);
  });

  it("previews a preset at once and writes one edit when done", async () => {
    const { target, popover, panel } = await opened();
    const before = target.modeler.exportDSL();
    const select = panel.querySelector("select")!;
    select.value = "large";
    select.dispatchEvent(new Event("change"));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(plotSize(target.modeler).width).toBeGreaterThan(1080);
    expect(target.modeler.canUndo()).toBe(false);

    popover.close();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(target.modeler.exportDSL()).toContain("size [");
    target.modeler.undo();
    expect(target.modeler.exportDSL()).toBe(before);
    expect(target.modeler.canUndo()).toBe(false);
  });

  it("refuses a width out of range with a message under the field", async () => {
    const { target, panel } = await opened();
    const [width] = panel.querySelectorAll<HTMLInputElement>("input");
    width!.value = "5";
    width!.dispatchEvent(new Event("change"));
    expect(width!.getAttribute("aria-invalid")).toBe("true");
    const error = document.getElementById(width!.getAttribute("aria-describedby")!);
    expect(error?.textContent).toBeTruthy();
    expect(target.modeler.exportDSL()).not.toContain("size [");
  });

  it("closes on Escape with the focus back on the menu trigger", async () => {
    const { target, popover, panel } = await opened();
    pressEscape(panel.querySelector("select")!);
    expect(popover.isOpen()).toBe(false);
    expect(document.activeElement).toBe(target.trigger);
  });

  it("closes without writing when an import replaces the map", async () => {
    const { target, popover, panel } = await opened();
    const select = panel.querySelector("select")!;
    select.value = "large";
    select.dispatchEvent(new Event("change"));
    await target.modeler.importDSL("title Other\ncomponent A [0.5, 0.5]");
    expect(popover.isOpen()).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(target.modeler.exportDSL()).not.toContain("size [");
    expect(target.modeler.canUndo()).toBe(false);
  });

  it("puts the size back without an edit when the canvas turns read-only", async () => {
    const { target, popover, panel } = await opened();
    const before = target.modeler.exportDSL();
    const select = panel.querySelector("select")!;
    select.value = "large";
    select.dispatchEvent(new Event("change"));
    await new Promise((resolve) => setTimeout(resolve, 0));
    target.modeler.get<WardleyReadOnly>("wardleyReadOnly").setReadOnly(true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(popover.isOpen()).toBe(false);
    expect(target.modeler.exportDSL()).toBe(before);
    expect(target.modeler.canUndo()).toBe(false);
  });
});
