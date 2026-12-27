import type EventBus from "diagram-js/lib/core/EventBus";
import type Rules from "diagram-js/lib/features/rules/Rules";
import type { Injector } from "didi";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EditLock, type EditLockChange } from "../src/index.js";
import { diagramWith } from "./diagram.js";

const CHANGED = "test.readOnly.changed";

class TestLock extends EditLock<"explore"> {
  static override $inject = ["eventBus", "injector"];

  constructor(eventBus: EventBus, injector: Injector) {
    super(eventBus, injector, {
      changedEvent: CHANGED,
      editRules: ["shape.move", "elements.delete"],
      vetoedEvents: ["copyPaste.pasteElements"],
      otherReasons: ["explore"],
      cancelOnLock: ["dragging"],
      closeOnLock: ["contextPad"],
    });
  }
}

const dragging = { cancel: vi.fn() };
const contextPad = { close: vi.fn() };

function setUp() {
  const diagram = diagramWith({
    __init__: ["testLock"],
    testLock: ["type", TestLock],
    dragging: ["value", dragging],
    contextPad: ["value", contextPad],
  });
  const changes: EditLockChange<"explore">[] = [];
  const eventBus = diagram.get<EventBus>("eventBus");
  eventBus.on(CHANGED, (event: EditLockChange<"explore">) => {
    changes.push({ readOnly: event.readOnly, shown: event.shown, reasons: event.reasons });
  });
  return {
    lock: diagram.get<TestLock>("testLock"),
    rules: diagram.get<Rules>("rules"),
    eventBus,
    changes,
    diagram,
  };
}

describe("EditLock", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    dragging.cancel.mockClear();
    contextPad.close.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("vetoes the edit rules and the vetoed events while it holds, and nothing else", () => {
    const { lock, rules, eventBus } = setUp();
    expect(rules.allowed("shape.move", {})).not.toBe(false);

    lock.setReadOnly(true);

    expect(rules.allowed("shape.move", {})).toBe(false);
    expect(rules.allowed("elements.delete", {})).toBe(false);
    expect(rules.allowed("shape.resize", {})).not.toBe(false);
    expect(eventBus.fire("copyPaste.pasteElements", {})).toBe(false);
    lock.setReadOnly(false);
    expect(rules.allowed("shape.move", {})).not.toBe(false);
  });

  it("shows its marks at once without a delay and announces the change once", () => {
    const { lock, changes } = setUp();
    lock.setReadOnly(true);
    lock.setReadOnly(true);
    expect(lock.isReadOnlyShown()).toBe(true);
    expect(changes).toEqual([{ readOnly: true, shown: true, reasons: ["document"] }]);
  });

  it("holds at once but shows its marks only after the delay, keeping the first timer", () => {
    const { lock, changes } = setUp();
    lock.setReadOnly(true, { delayMs: 800 });
    expect(lock.isReadOnly()).toBe(true);
    expect(lock.isReadOnlyShown()).toBe(false);
    vi.advanceTimersByTime(500);
    lock.setReadOnly(true, { delayMs: 800 });
    vi.advanceTimersByTime(300);
    expect(lock.isReadOnlyShown()).toBe(true);
    expect(changes).toEqual([
      { readOnly: true, shown: false, reasons: ["document"] },
      { readOnly: true, shown: true, reasons: ["document"] },
    ]);
  });

  it("never shows the marks of a lock that ended before its delay", () => {
    const { lock } = setUp();
    lock.setReadOnly(true, { delayMs: 800 });
    lock.setReadOnly(false);
    vi.advanceTimersByTime(1000);
    expect(lock.isReadOnlyShown()).toBe(false);
    expect(lock.isReadOnly()).toBe(false);
  });

  it("keeps another reason when the document lock ends, without marks", () => {
    const { lock, changes } = setUp();
    lock.setLock("explore", true);
    lock.setReadOnly(true);
    lock.setReadOnly(false);
    expect(lock.isReadOnly()).toBe(true);
    expect(lock.isLockedBy("explore")).toBe(true);
    expect(lock.isLockedBy("document")).toBe(false);
    expect(changes).toEqual([
      { readOnly: true, shown: false, reasons: ["explore"] },
      { readOnly: true, shown: true, reasons: ["document", "explore"] },
      { readOnly: true, shown: false, reasons: ["explore"] },
    ]);
  });

  it("ends what runs and closes what is open when the canvas locks, once", () => {
    const { lock } = setUp();
    lock.setReadOnly(true);
    lock.setLock("explore", true);
    expect(dragging.cancel).toHaveBeenCalledTimes(1);
    expect(contextPad.close).toHaveBeenCalledTimes(1);
  });

  it("drops a waiting timer when the diagram is destroyed", () => {
    const { lock, diagram, changes } = setUp();
    lock.setReadOnly(true, { delayMs: 800 });
    diagram.destroy();
    vi.advanceTimersByTime(1000);
    expect(changes).toHaveLength(1);
  });
});
