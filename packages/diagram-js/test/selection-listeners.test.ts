import EventBus from "diagram-js/lib/core/EventBus";
import { describe, expect, it } from "vitest";
import { SelectionListeners } from "../src/index.js";

describe("SelectionListeners", () => {
  it("delivers each new selection, knows while it delivers and stops after unsubscribe", () => {
    const eventBus = new EventBus();
    let destroyed = false;
    const listeners = new SelectionListeners(eventBus, () => destroyed);
    const seen: unknown[][] = [];
    const unsubscribe = listeners.subscribe((selected) => {
      expect(listeners.delivering()).toBe(true);
      seen.push(selected);
    });
    eventBus.fire("selection.changed", { newSelection: ["a"] });
    expect(listeners.delivering()).toBe(false);
    destroyed = true;
    eventBus.fire("selection.changed", { newSelection: ["b"] });
    destroyed = false;
    unsubscribe();
    eventBus.fire("selection.changed", { newSelection: ["c"] });
    expect(seen).toEqual([["a"]]);
  });
});
