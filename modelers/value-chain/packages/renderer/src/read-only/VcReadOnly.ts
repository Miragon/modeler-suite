import type EventBus from "diagram-js/lib/core/EventBus";
import type { Injector } from "didi";
import { EditLock, type ReadOnlyOptions } from "@miragon/modeler-diagram-js";

/**
 * Fired with `{ readOnly, shown, reasons }` whenever the lock changes, and once more when the marks
 * of a lock set with `delayMs` show.
 */
export const READ_ONLY_CHANGED_EVENT = "valueChain.readOnly.changed";

/** How long the palette's marks of the lock wait (default 0); the lock itself holds at once. */
export type VcReadOnlyOptions = ReadOnlyOptions;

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
  "elements.align",
  "elements.distribute",
];

/**
 * Locks every edit on the canvas while its document cannot be saved from it (an invalid file,
 * guide §13.5): the rules veto each edit and the editing keys and tools check `isReadOnly()`;
 * selection, lasso, hand, zoom, copy and export keep working.
 */
export default class VcReadOnly extends EditLock {
  static override $inject = ["eventBus", "injector"];

  constructor(eventBus: EventBus, injector: Injector) {
    super(eventBus, injector, {
      changedEvent: READ_ONLY_CHANGED_EVENT,
      editRules: EDIT_RULES,
      vetoedEvents: ["copyPaste.pasteElements", "directEditing.activate.allowed"],
      cancelOnLock: ["directEditing", "dragging"],
      closeOnLock: ["popupMenu", "contextPad"],
    });
  }
}
