import type EventBus from "diagram-js/lib/core/EventBus";
import type { Injector } from "didi";
import { EditLock, type ReadOnlyOptions } from "@miragon/modeler-diagram-js";

/**
 * Fired with `{ readOnly, shown, reasons }` whenever the lock changes, and once more when the marks
 * of a lock set with `delayMs` show.
 */
export const READ_ONLY_CHANGED_EVENT = "cm.readOnly.changed";

/** How long the palette's marks of the lock wait (default 0); the lock itself holds at once. */
export type CmReadOnlyOptions = ReadOnlyOptions;

const EDIT_RULES = [
  "elements.move",
  "shape.move",
  "shape.resize",
  "shape.create",
  "elements.create",
  "shape.append",
  "connection.start",
  "connection.create",
  "connection.reconnect",
  "connection.updateWaypoints",
  "elements.delete",
];

/**
 * Locks every edit on the canvas while the document behind it cannot be saved from the canvas
 * (an invalid file in an IDE host, guide §13.5): no move, create, connect or delete through the
 * rules, and the keyboard, context pad, connect handles and label editor consult `isReadOnly()`.
 * Selection, zoom, pan and export stay. Its marks are the palette's.
 */
export default class CmReadOnly extends EditLock {
  static override $inject = ["eventBus", "injector"];

  constructor(eventBus: EventBus, injector: Injector) {
    super(eventBus, injector, { changedEvent: READ_ONLY_CHANGED_EVENT, editRules: EDIT_RULES });
  }
}
