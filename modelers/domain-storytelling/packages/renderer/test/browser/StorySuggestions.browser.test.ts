import "../../src/style/domain-storytelling.css";

import type Canvas from "diagram-js/lib/core/Canvas";
import { afterEach, describe, expect, it } from "vitest";
import type { CollaborativeDomainStoryModeler } from "../../src/index.js";
import { hitOf, mounts } from "./support/mount.js";
import { keyOn } from "./support/pointer.js";

/** A story of 30 work objects, "Work item 0" to "Work item 29". */
const MANY_NAMES = JSON.stringify({
  domainStory: {
    businessObjects: Array.from({ length: 30 }, (_, index) => ({
      id: `item_${index}`,
      type: "domainStory:workObjectDocument",
      name: `Work item ${index}`,
      x: 100 + (index % 6) * 120,
      y: 100 + Math.floor(index / 6) * 120,
    })),
  },
});

async function suggestionsFor(modeler: CollaborativeDomainStoryModeler, typed: string) {
  await modeler.importText(MANY_NAMES);
  hitOf(modeler, "item_0").dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
  const { container } = modeler.diagram;
  const box = container.querySelector<HTMLElement>(".djs-direct-editing-content")!;
  box.textContent = typed;
  box.dispatchEvent(new InputEvent("input", { bubbles: true }));
  return { box, list: container.querySelector<HTMLElement>(".autocomplete-items")! };
}

/** The observer hears of a key's change in a microtask. */
const afterTheKey = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("the names under the label editor", () => {
  afterEach(() => {
    mounts.unmountAll();
    expect(mounts.reportedErrors()).toEqual([]);
  });

  it("show eight at a time and the one the arrow keys chose, in both directions", async () => {
    const { box, list } = await suggestionsFor(mounts.modeler(), "W");
    expect(list.children).toHaveLength(30);
    expect(list.getBoundingClientRect().height).toBe(236);
    const chosenIsShown = () => {
      const [shown, chosen] = [list, list.querySelector(".autocomplete-active")!].map((element) =>
        element.getBoundingClientRect(),
      );
      return chosen!.top >= shown!.top && chosen!.bottom <= shown!.bottom;
    };
    for (let press = 0; press < 28; press += 1) {
      keyOn(box, { key: "ArrowDown" });
      await afterTheKey();
      expect(chosenIsShown(), `after ${press + 1} times down`).toBe(true);
    }
    expect(list.scrollTop).toBeGreaterThan(0);
    for (let press = 0; press < 20; press += 1) keyOn(box, { key: "ArrowUp" });
    await afterTheKey();
    expect(list.querySelector(".autocomplete-active")!.textContent).toBe("Work item 7");
    expect(chosenIsShown()).toBe(true);
  });

  it("take the wheel, which on the canvas would end the editing", async () => {
    const modeler = mounts.modeler();
    const { list } = await suggestionsFor(modeler, "W");
    await afterTheKey();
    const before = modeler.diagram.get<Canvas>("canvas").viewbox();
    list.firstElementChild!.dispatchEvent(
      new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY: 60 }),
    );
    expect(modeler.diagram.get<Canvas>("canvas").viewbox()).toMatchObject({
      x: before.x,
      y: before.y,
    });
    expect(list.isConnected).toBe(true);
  });
});
