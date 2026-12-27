import type EventBus from "diagram-js/lib/core/EventBus";
import type { Injector } from "didi";
import { EditLock, type ReadOnlyOptions } from "@miragon/modeler-diagram-js";

/**
 * Fired with `{ readOnly, shown, reasons }` whenever the lock changes, and once more when the marks
 * of a lock set with `delayMs` show.
 */
export const READ_ONLY_CHANGED_EVENT = "tt.readOnly.changed";

/** How long the palette's marks of the lock wait (default 0); the lock itself holds at once. */
export type TtReadOnlyOptions = ReadOnlyOptions;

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
 * Locks every edit while the canvas cannot save the document (an invalid file in an IDE host, guide
 * §13.5). The rules veto the edits; the keyboard, context pad and label editor ask `isReadOnly()`,
 * which rules alone do not stop.
 */
export default class TtReadOnly extends EditLock {
  static override $inject = ["eventBus", "injector"];

  constructor(eventBus: EventBus, injector: Injector) {
    super(eventBus, injector, { changedEvent: READ_ONLY_CHANGED_EVENT, editRules: EDIT_RULES });
  }
}
