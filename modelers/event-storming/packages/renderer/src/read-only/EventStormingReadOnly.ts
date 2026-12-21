import type EventBus from "diagram-js/lib/core/EventBus";
import type { Injector } from "didi";
import { EditLock, type ReadOnlyOptions } from "@miragon/modeler-diagram-js";

/**
 * Fired with `{ readOnly, shown, reasons }` whenever the lock changes, and once more when the marks
 * of a lock set with `delayMs` show.
 */
export const READ_ONLY_CHANGED_EVENT = "eventStorming.readOnly.changed";

/**
 * How long the lock's marks wait (default 0): the palette's `aria-disabled` and the hidden
 * spelling-variant dots. The lock itself holds at once.
 */
export type EventStormingReadOnlyOptions = ReadOnlyOptions;

const EDIT_RULES = [
  "elements.move",
  "shape.move",
  "shape.resize",
  "shape.create",
  "elements.create",
  "shape.append",
  "shape.attach",
  "connection.start",
  "connection.create",
  "connection.reconnect",
  "connection.updateWaypoints",
  "elements.delete",
];

/**
 * Locks every edit while the document behind the board cannot be saved from the canvas (an invalid
 * file in an IDE host, guide §13.5): the rules veto them, and the keyboard, palette, context pad,
 * label editor and handles ask `isReadOnly()`. Selection, zoom, pan and export stay.
 */
export default class EventStormingReadOnly extends EditLock {
  static override $inject = ["eventBus", "injector"];

  constructor(eventBus: EventBus, injector: Injector) {
    super(eventBus, injector, { changedEvent: READ_ONLY_CHANGED_EVENT, editRules: EDIT_RULES });
  }
}
