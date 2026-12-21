import { describe, expect, it } from "vitest";
import EventBus from "diagram-js/lib/core/EventBus";
import type { WardleyMap } from "@miragon/wardley-schema-model";
import WardleySourceOrder from "../src/io/WardleySourceOrder.js";

function mapWith(elementIds: string[], edgeIds: string[]): WardleyMap {
  return {
    elements: elementIds.map((id) => ({ id })),
    edges: edgeIds.map((id) => ({ id })),
  } as unknown as WardleyMap;
}

const ids = (items: readonly { id: string }[]): string[] => items.map((item) => item.id);

describe("WardleySourceOrder", () => {
  it("sorts by the last imported map and appends unknown items in their given order", () => {
    const eventBus = new EventBus();
    const sourceOrder = new WardleySourceOrder(eventBus);
    eventBus.fire("import.render.start", { map: mapWith(["c", "a", "b"], ["e2", "e1"]) });

    const registryOrder = [{ id: "a" }, { id: "new1" }, { id: "b" }, { id: "new2" }, { id: "c" }];
    expect(ids(sourceOrder.sortElements(registryOrder))).toEqual(["c", "a", "b", "new1", "new2"]);
    expect(ids(sourceOrder.sortEdges([{ id: "e1" }, { id: "e3" }, { id: "e2" }]))).toEqual([
      "e2",
      "e1",
      "e3",
    ]);
  });

  it("forgets the imported order when the diagram is cleared", () => {
    const eventBus = new EventBus();
    const sourceOrder = new WardleySourceOrder(eventBus);
    eventBus.fire("import.render.start", { map: mapWith(["b", "a"], ["e2", "e1"]) });
    eventBus.fire("diagram.clear");
    expect(ids(sourceOrder.sortElements([{ id: "a" }, { id: "b" }]))).toEqual(["a", "b"]);
    expect(ids(sourceOrder.sortEdges([{ id: "e1" }, { id: "e2" }]))).toEqual(["e1", "e2"]);
  });

  it("forgets the previous map on re-import", () => {
    const eventBus = new EventBus();
    const sourceOrder = new WardleySourceOrder(eventBus);
    eventBus.fire("import.render.start", { map: mapWith(["a", "b"], []) });
    eventBus.fire("import.render.start", { map: mapWith(["b", "x"], []) });
    expect(ids(sourceOrder.sortElements([{ id: "a" }, { id: "x" }, { id: "b" }]))).toEqual([
      "b",
      "x",
      "a",
    ]);
  });
});
