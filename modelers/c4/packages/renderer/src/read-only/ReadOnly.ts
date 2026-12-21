import type EventBus from "diagram-js/lib/core/EventBus";
import type { Injector } from "didi";
import { EditLock } from "@miragon/modeler-diagram-js";

/** Fired with `{ readOnly, shown, reasons }` whenever the lock changes. */
export const READ_ONLY_CHANGED_EVENT = "readOnly.changed";

const EDIT_RULES = [
  "elements.move",
  "shape.move",
  "shape.resize",
  "shape.create",
  "elements.create",
  "elements.delete",
  "connection.start",
  "connection.create",
  "connection.updateWaypoints",
];

/**
 * The canvas's own lock for a document it cannot save (an invalid file in the IDE host, guide
 * §13.5), toggled together with `shell.setReadOnly`: the rules veto every edit, the label editor
 * stays shut, and what was under way when the lock arrived (a label edit, a drag) ends. Selection,
 * lasso, hand, zoom and export keep working.
 */
export default class ReadOnly extends EditLock {
  static override $inject = ["eventBus", "injector"];

  constructor(eventBus: EventBus, injector: Injector) {
    super(eventBus, injector, {
      changedEvent: READ_ONLY_CHANGED_EVENT,
      editRules: EDIT_RULES,
      cancelOnLock: ["labelEditing", "dragging"],
    });
  }
}
