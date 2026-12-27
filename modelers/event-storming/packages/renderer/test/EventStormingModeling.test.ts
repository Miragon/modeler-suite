import { describe, it, expect } from "vitest";
import EventBus from "diagram-js/lib/core/EventBus";
import CommandStack from "diagram-js/lib/command/CommandStack";
import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type { Injector } from "didi";
import type { BoardConfig } from "@miragon/event-storming-schema-model";
import EventStormingModeling from "../src/modeling/EventStormingModeling.js";
import EventStormingExporter from "../src/io/EventStormingExporter.js";
import { ROOT_ID } from "../src/io/index.js";
import { NoteBox, STICKY_STYLES } from "../src/draw/index.js";
import type { EventStormingShape } from "../src/model/index.js";

// Real EventBus + CommandStack so setLevel runs through the actual undo/redo machinery and the
// real exporter proves the level lands in (and leaves) the serialized board config.
function harness(config: BoardConfig | null = { title: "Fixture" }) {
  const root = { id: ROOT_ID, ...(config ? { businessObject: { config } } : {}) };
  const canvas = { getRootElement: () => root } as unknown as Canvas;
  const registry = { get: (id: string) => (id === ROOT_ID ? root : undefined) };
  const eventBus = new EventBus();
  const commandStack = new CommandStack(eventBus, {
    instantiate: (Type: new () => unknown) => new Type(),
  } as unknown as Injector);
  const modeling = new EventStormingModeling(
    commandStack,
    canvas,
    registry as unknown as ElementRegistry,
    eventBus,
  );
  const exporter = new EventStormingExporter({
    getAll: () => [],
    get: registry.get,
  } as unknown as ElementRegistry);
  return { modeling, exporter, commandStack, eventBus };
}

describe("EventStormingModeling: setLevel/getLevel", () => {
  it("defaults to design and round-trips setLevel through export, undo and redo", () => {
    const { modeling, exporter, commandStack } = harness();
    expect(modeling.getLevel()).toBe("design");

    modeling.setLevel("big-picture");
    expect(modeling.getLevel()).toBe("big-picture");
    expect(exporter.export().config.level).toBe("big-picture");

    commandStack.undo();
    expect(modeling.getLevel()).toBe("design");
    expect(exporter.export().config.level).toBeUndefined();

    commandStack.redo();
    expect(modeling.getLevel()).toBe("big-picture");
    expect(exporter.export().config.level).toBe("big-picture");
  });

  it("keeps title and style when changing the level", () => {
    const { modeling, exporter } = harness({ title: "Checkout", style: "dark" });
    modeling.setLevel("process");
    expect(exporter.export().config).toEqual({
      title: "Checkout",
      style: "dark",
      level: "process",
    });
  });

  it("fires commandStack.changed on setLevel and its undo (the apps persist on it)", () => {
    const { modeling, commandStack, eventBus } = harness();
    let changed = 0;
    eventBus.on("commandStack.changed", () => changed++);
    modeling.setLevel("process");
    expect(changed).toBe(1);
    commandStack.undo();
    expect(changed).toBe(2);
  });

  it("treats setLevel to the already-effective level as a no-op (no undo step)", () => {
    const { modeling, commandStack, exporter } = harness();
    modeling.setLevel("design");
    expect(commandStack.canUndo()).toBe(false);
    // The config stays minimal: absent level already means design.
    expect(exporter.export().config.level).toBeUndefined();
  });

  it("creates the root config on a board that has none yet", () => {
    const { modeling, exporter } = harness(null);
    modeling.setLevel("big-picture");
    expect(modeling.getLevel()).toBe("big-picture");
    expect(exporter.export().config).toEqual({ title: "Untitled Board", level: "big-picture" });
  });

  // Regression: the palette asks for the level at BOOTSTRAP, before any board is imported.
  // canvas.getRootElement() would CREATE an implicit root as a side effect; that stale root later
  // crashed the importer's root swap ("Cannot set properties of undefined (setting 'secondaryGfx')").
  it("getLevel before any import defaults to design without touching the canvas root", () => {
    const canvas = {
      getRootElement: () => {
        throw new Error("getLevel must not create an implicit root");
      },
    } as unknown as Canvas;
    const eventBus = new EventBus();
    const commandStack = new CommandStack(eventBus, {
      instantiate: (Type: new () => unknown) => new Type(),
    } as unknown as Injector);
    const modeling = new EventStormingModeling(
      commandStack,
      canvas,
      { get: () => undefined } as unknown as ElementRegistry,
      eventBus,
    );
    expect(modeling.getLevel()).toBe("design");
  });
});

// Real EventBus + CommandStack: the provisional confirmation and a relabel must each be ONE
// undoable command.
function commandHarness() {
  const eventBus = new EventBus();
  const commandStack = new CommandStack(eventBus, {
    instantiate: (Type: new () => unknown) => new Type(),
  } as unknown as Injector);
  const modeling = new EventStormingModeling(
    commandStack,
    { getRootElement: () => ({ id: "event-storming-root" }) } as unknown as Canvas,
    { get: () => undefined } as unknown as ElementRegistry,
    eventBus,
  );
  return { modeling, commandStack, eventBus };
}

function provisional(): EventStormingShape {
  const { width, height } = STICKY_STYLES.event;
  return {
    id: "event_1",
    eventStormingType: "event",
    eventStormingLabel: "",
    provisional: true,
    x: 400 - width / 2,
    y: 300 - height / 2,
    width,
    height,
  } as unknown as EventStormingShape;
}

describe("EventStormingModeling.setStickyKind: provisional (blank append) sticky", () => {
  it("confirms the chosen kind and clears `provisional` in ONE undoable command", () => {
    const { modeling, commandStack } = commandHarness();
    const shape = provisional();

    modeling.setStickyKind(shape, "policy");
    expect(shape.eventStormingType).toBe("policy");
    expect(shape.provisional).toBeUndefined();
    // Recentered to the new kind's box, exactly like a regular retype.
    expect(shape.width).toBe(STICKY_STYLES.policy.width);
    expect(shape.height).toBe(STICKY_STYLES.policy.height);
    expect(shape.x + shape.width / 2).toBe(400);
    expect(shape.y + shape.height / 2).toBe(300);

    // ONE undo step restores the blank provisional state entirely.
    commandStack.undo();
    expect(commandStack.canUndo()).toBe(false);
    expect(shape.provisional).toBe(true);
    expect(shape.eventStormingType).toBe("event");
    expect(shape.width).toBe(STICKY_STYLES.event.width);

    commandStack.redo();
    expect(shape.provisional).toBeUndefined();
    expect(shape.eventStormingType).toBe("policy");
  });

  // Picking the placeholder kind again IS a confirmation — the same-kind early-out must not
  // leave the sticky provisional.
  it("confirms even the placeholder kind itself (no same-kind no-op)", () => {
    const { modeling, commandStack } = commandHarness();
    const shape = provisional();

    modeling.setStickyKind(shape, "event");
    expect(shape.provisional).toBeUndefined();
    expect(shape.eventStormingType).toBe("event");
    expect(commandStack.canUndo()).toBe(true);
  });

  it("keeps the same-kind no-op for regular stickies", () => {
    const { modeling, commandStack } = commandHarness();
    const shape = provisional();
    delete shape.provisional;
    modeling.setStickyKind(shape, "event");
    expect(commandStack.canUndo()).toBe(false);
  });
});

describe("EventStormingModeling.restorePlaceholder", () => {
  it("makes an imported sticky the blank placeholder again, outside the undo history", () => {
    const { modeling, commandStack, eventBus } = commandHarness();
    const shape = provisional();
    delete shape.provisional;
    shape.eventStormingLabel = "Event";
    const changed: unknown[] = [];
    eventBus.on("element.changed", (event: { element: unknown }) => changed.push(event.element));

    modeling.restorePlaceholder(shape);

    expect(shape.provisional).toBe(true);
    expect(shape.eventStormingLabel).toBe("");
    expect(changed).toEqual([shape]);
    expect(commandStack.canUndo()).toBe(false);
  });
});

function noteShape(label: string, box?: { width: number; height: number }): EventStormingShape {
  const { width, height } = box ?? new NoteBox(label).metrics();
  return {
    id: "note_kickoff",
    eventStormingType: "note",
    eventStormingLabel: label,
    x: 100,
    y: 100,
    width,
    height,
  } as unknown as EventStormingShape;
}

describe("EventStormingModeling.updateLabel: manual vs auto note boxes", () => {
  it("preserves a MANUAL box on relabel (the user chose it) — undo restores the label", () => {
    const { commandStack, modeling } = commandHarness();
    const note = noteShape("Kickoff", { width: 240, height: 160 });

    modeling.updateLabel(note, "Kickoff v2");
    expect(note.eventStormingLabel).toBe("Kickoff v2");
    expect(note.width).toBe(240);
    expect(note.height).toBe(160);
    expect(note.x).toBe(100);
    expect(note.y).toBe(100);

    commandStack.undo();
    expect(note.eventStormingLabel).toBe("Kickoff");
    expect(note.width).toBe(240);
  });

  it("recomputes an AUTO box to the new text metrics, keeping the center", () => {
    const { modeling } = commandHarness();
    const note = noteShape("Kickoff");
    const cx = note.x + note.width / 2;
    const cy = note.y + note.height / 2;

    modeling.updateLabel(note, "A much longer note label\nsecond line");
    const expected = new NoteBox("A much longer note label\nsecond line").metrics();
    expect(note.width).toBe(expected.width);
    expect(note.height).toBe(expected.height);
    expect(note.x + note.width / 2).toBe(cx);
    expect(note.y + note.height / 2).toBe(cy);
  });
});
