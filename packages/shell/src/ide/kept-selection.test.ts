import { describe, expect, it } from "vitest";

import { KeptSelection } from "./kept-selection.js";

interface FakeElement {
  id: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

const box = (x: number) => ({ x, y: 0, width: 10, height: 10 });

function canvas(
  registered: readonly FakeElement[],
  surface: { selected: string[]; boxes: Record<string, ReturnType<typeof box>> },
) {
  let selected: FakeElement[] = [];
  const selection = {
    get: () => selected,
    select: (elements: FakeElement[] | null) => void (selected = elements ?? []),
  };
  const services: Record<string, unknown> = {
    selection,
    elementRegistry: { get: (id: string) => registered.find((element) => element.id === id) },
  };
  const kept = new KeptSelection(
    { get: <T>(name: string) => services[name] as T },
    {
      selection: () => surface.selected,
      onSelection: () => () => undefined,
      bounds: (id) => surface.boxes[id],
    },
  );
  return { kept, selection };
}

describe("KeptSelection", () => {
  it("takes a renamed element's document id and leaves its old canvas id, which may name another", () => {
    const renamed = { id: "tea", ...box(0) };
    const { kept, selection } = canvas([renamed], {
      selected: ["coffee"],
      boxes: { coffee: box(0) },
    });
    selection.select([renamed]);
    expect(kept.idsAcrossImport()).toEqual(["coffee"]);
  });

  it("keeps the canvas id of an arrow and of a note the surface does not report", () => {
    const elements = [{ id: "tea", ...box(0) }, { id: "dep_1" }, { id: "note_1", ...box(50) }];
    const { kept, selection } = canvas(elements, { selected: ["tea"], boxes: { tea: box(0) } });
    selection.select([...elements]);
    expect(kept.idsAcrossImport()).toEqual(["tea", "dep_1", "note_1"]);
  });

  it("keeps a selection of arrows alone", () => {
    const arrow = { id: "dep_1" };
    const { kept, selection } = canvas([arrow], { selected: [], boxes: {} });
    selection.select([arrow]);
    expect(kept.idsAcrossImport()).toEqual(["dep_1"]);
  });

  it("selects only what the canvas still has", () => {
    const tea = { id: "tea", ...box(0) };
    const { kept, selection } = canvas([tea], { selected: [], boxes: {} });
    kept.reselect(["tea", "gone", "tea"]);
    expect(selection.get()).toEqual([tea]);
  });

  it("selects nothing while a task runs and the same elements after it, also when it fails", async () => {
    const tea = { id: "tea", ...box(0) };
    const { kept, selection } = canvas([tea], { selected: ["tea"], boxes: {} });
    selection.select([tea]);
    const during = kept.hiddenDuring(async () => {
      expect(selection.get()).toEqual([]);
      throw new Error("no picture");
    });
    await expect(during).rejects.toThrow("no picture");
    expect(selection.get()).toEqual([tea]);
  });
});
