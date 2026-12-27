import { describe, it, expect } from "vitest";
import EventBus from "diagram-js/lib/core/EventBus";
import EventStormingResizeBehavior from "../src/resize/EventStormingResizeBehavior.js";
import { NOTE_MIN_RESIZE, NoteBox } from "../src/draw/index.js";

const note = {
  id: "note_hint",
  eventStormingType: "note",
  eventStormingLabel: "Hint",
  x: 100,
  y: 100,
  ...new NoteBox("Hint").metrics(),
};

describe("EventStormingResizeBehavior: minimum bounds", () => {
  function minDimensionsFor(shape: unknown) {
    const eventBus = new EventBus();
    new EventStormingResizeBehavior(eventBus);
    const context: { shape: unknown; minDimensions?: { width: number; height: number } } = {
      shape,
    };
    eventBus.fire("resize.start", { context });
    return context.minDimensions;
  }

  it("clamps note resizing to NOTE_MIN_RESIZE (60x40) via resize.start minDimensions", () => {
    expect(minDimensionsFor(note)).toEqual({ width: 60, height: 40 });
    expect(NOTE_MIN_RESIZE).toEqual({ width: 60, height: 40 });
  });

  it("leaves non-note shapes alone (they are not resizable in the first place)", () => {
    const sticky = { id: "cmd_x", eventStormingType: "command", eventStormingLabel: "X" };
    expect(minDimensionsFor(sticky)).toBeUndefined();
    expect(minDimensionsFor(undefined)).toBeUndefined();
  });
});
