import "../../src/style/domain-storytelling.css";

import type Canvas from "diagram-js/lib/core/Canvas";
import { EXAMPLE_DOCUMENT } from "@miragon/domain-storytelling-schema-model";
import { afterEach, describe, expect, it } from "vitest";
import type { CollaborativeDomainStoryModeler } from "../../src/index.js";
import { mounts } from "./support/mount.js";

function paletteOf(modeler: CollaborativeDomainStoryModeler): HTMLElement {
  return modeler.diagram.container.querySelector<HTMLElement>(".djs-palette")!;
}

/** Lays the entries in one row that scrolls inside `width`, as the shell's skin does. */
function inOneRowOf(palette: HTMLElement, width: number): void {
  palette.style.cssText = `width: ${width}px; overflow-x: auto; overflow-y: hidden;`;
  palette.querySelector<HTMLElement>(".djs-palette-entries")!.style.width = "900px";
}

function hiddenEnds(palette: HTMLElement): string | null {
  return palette.getAttribute("data-hidden-entries");
}

function wheelOn(target: Element, init: WheelEventInit): WheelEvent {
  const event = new WheelEvent("wheel", { bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}

describe("a palette wider than its host (guide §5.15)", () => {
  afterEach(() => {
    mounts.unmountAll();
    expect(mounts.reportedErrors()).toEqual([]);
  });

  it("scrolls sideways by an upright wheel, the canvas stays, and says which end hides entries", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    const palette = paletteOf(modeler);
    const canvas = modeler.diagram.get<Canvas>("canvas");
    inOneRowOf(palette, 300);
    await expect.poll(() => hiddenEnds(palette)).toBe("end");
    const before = canvas.viewbox();

    wheelOn(palette.querySelector(".entry")!, { deltaY: 120 });
    expect(palette.scrollLeft).toBe(120);
    await expect.poll(() => hiddenEnds(palette)).toBe("start end");

    wheelOn(palette.querySelector(".entry")!, { deltaX: 2000 });
    await expect.poll(() => hiddenEnds(palette)).toBe("start");
    expect(canvas.viewbox()).toMatchObject({ x: before.x, y: before.y, scale: before.scale });
  });

  it("brings the entry the keyboard reaches clear of the fades, not one that is clicked", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    const palette = paletteOf(modeler);
    inOneRowOf(palette, 300);
    await expect.poll(() => hiddenEnds(palette)).toBe("end");
    const entries = [...palette.querySelectorAll<HTMLElement>(".entry")];
    // The shell's skin makes the entries stops of the keyboard.
    for (const entry of entries) entry.tabIndex = -1;
    const clear = (entry: HTMLElement) => {
      const [island, box] = [palette.getBoundingClientRect(), entry.getBoundingClientRect()];
      return box.left >= island.left + 32 && box.right <= island.right - 32;
    };
    const cut = entries.find((entry) => !clear(entry) && entry.offsetLeft > 200)!;

    cut.focus({ focusVisible: false } as FocusOptions);
    expect(palette.scrollLeft).toBe(0);
    cut.blur();
    cut.focus({ focusVisible: true } as FocusOptions);
    expect(clear(cut)).toBe(true);

    const back = [...entries]
      .reverse()
      .find(
        (entry) => entry.getBoundingClientRect().left < palette.getBoundingClientRect().left + 20,
      )!;
    back.focus({ focusVisible: true } as FocusOptions);
    expect(clear(back) || palette.scrollLeft === 0).toBe(true);
  });

  it("leaves the wheel to the canvas once it shows every entry", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    const palette = paletteOf(modeler);
    inOneRowOf(palette, 300);
    await expect.poll(() => hiddenEnds(palette)).toBe("end");
    inOneRowOf(palette, 950);
    await expect.poll(() => hiddenEnds(palette)).toBeNull();
    const before = modeler.diagram.get<Canvas>("canvas").viewbox();

    wheelOn(palette.querySelector(".entry")!, { deltaY: 120 });

    expect(modeler.diagram.get<Canvas>("canvas").viewbox().y).not.toBe(before.y);
  });
});
