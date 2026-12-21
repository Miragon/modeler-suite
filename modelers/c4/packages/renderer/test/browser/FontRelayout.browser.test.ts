import { afterEach, describe, expect, it } from "vitest";
import { TEXT_RELAYOUT_EVENT, type FontRelayout } from "../../src/draw/index.js";
import { everyPart } from "../support/handBuiltScenes.js";
import {
  destroyDrawings,
  exportOf,
  loadGeist,
  mountDrawing,
  registerGeist,
  removeFonts,
} from "./support/drawingHarness.js";

afterEach(() => {
  destroyDrawings();
  removeFonts();
});

describe("Geist and the relayout (SPEC 6.3)", () => {
  it("with the faces loaded first, schedules no relayout: a later fonts.load leaves the export as it was", async () => {
    await loadGeist();
    const shown = everyPart();
    const drawing = mountDrawing(shown);
    let relayouts = 0;
    drawing.eventBus.on(TEXT_RELAYOUT_EVENT, () => (relayouts += 1));
    expect(await drawing.diagram.get<FontRelayout>("c4FontRelayout").settled).toBe(false);
    const first = exportOf(drawing, shown);
    await document.fonts.load("600 15px 'Geist Variable'");
    await document.fonts.load("400 13px 'Geist Variable'");
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(relayouts).toBe(0);
    expect(exportOf(drawing, shown)).toBe(first);
  });

  it("drawn while the face still loads, lays everything out again once it arrived", async () => {
    registerGeist();
    const shown = everyPart();
    const drawing = mountDrawing(shown);
    const changed: string[] = [];
    let relayouts = 0;
    drawing.eventBus.on(TEXT_RELAYOUT_EVENT, () => (relayouts += 1));
    drawing.eventBus.on(
      ["shape.changed", "connection.changed"],
      (event: { element: { id: string } }) => changed.push(event.element.id),
    );
    expect(await drawing.diagram.get<FontRelayout>("c4FontRelayout").settled).toBe(true);
    expect(relayouts).toBe(1);
    expect(new Set(changed)).toEqual(
      new Set([
        "boundary:bank",
        "customer",
        "shop",
        "database",
        "browser",
        "rel:customer->shop",
        "rel:shop->database",
      ]),
    );
    expect(drawing.canvas.getLayer("c4-title").querySelectorAll("text")).toHaveLength(2);
  });

  it("does nothing once the diagram is destroyed while the face loads", async () => {
    registerGeist();
    const drawing = mountDrawing(everyPart());
    const relayout = drawing.diagram.get<FontRelayout>("c4FontRelayout");
    drawing.destroy();
    expect(await relayout.settled).toBe(false);
  });
});
