import type Canvas from "diagram-js/lib/core/Canvas";
import type EventBus from "diagram-js/lib/core/EventBus";
import type { Injector } from "didi";
import {
  DOCUMENT_LOCK,
  EditLock,
  type EditLockChange,
  type ReadOnlyOptions,
} from "@miragon/modeler-diagram-js";

/**
 * Fired with `{ readOnly, shown, reasons }` whenever a reason of the lock comes or goes, and once
 * more when the marks of a document lock set with `delayMs` show.
 */
export const READ_ONLY_CHANGED = "wardley.readOnly.changed";

/**
 * Why the canvas is locked: `"document"` while the host cannot save the map (`setReadOnly`),
 * `"explore"` while explore mode shows the map step by step (`setExploreLock`).
 */
export type WardleyLockReason = typeof DOCUMENT_LOCK | "explore";

/** The payload of `READ_ONLY_CHANGED`. */
export type WardleyReadOnlyChangedEvent = EditLockChange<"explore">;

/** How long the palette's marks of the lock wait (default 0); the lock itself holds at once. */
export type WardleyReadOnlyOptions = ReadOnlyOptions;

/** On the viewer container while the document is locked: the CSS hides the editing handles. */
const LOCKED_CLASS = "wardley-read-only";

/** Before every other listener, so the container is marked when they hear of the lock. */
const CONTAINER_MARK_PRIORITY = 5000;

const EDIT_RULES = [
  "elements.move",
  "shape.move",
  "shape.create",
  "elements.create",
  "shape.resize",
  "shape.append",
  "shape.replace",
  "connection.start",
  "connection.create",
  "connection.reconnect",
  "connection.reconnectStart",
  "connection.reconnectEnd",
  "connection.updateWaypoints",
  "elements.delete",
];

/**
 * Locks every edit on the canvas while a host cannot save what the canvas would change: an
 * invalid file in an IDE shows the last valid map read-only until the text is valid again (guide
 * §13.5). The rules veto move, resize, create, connect and delete; the context pad, the label,
 * link and colour editors, the evolve, label and drawing handles, the map-size handles, the draw
 * tool and the edit keys ask `isReadOnly()`. Selection, zoom, pan, copy and export stay.
 *
 * Explore mode locks the canvas for a reason of its own (`setExploreLock`), so the host's
 * `setReadOnly(false)` on every valid import never ends it, and the end of explore mode never
 * lifts the lock of an invalid file. Only the document lock marks the palette and the container.
 */
export default class WardleyReadOnly extends EditLock<"explore"> {
  static override $inject = ["eventBus", "canvas", "injector"];

  constructor(eventBus: EventBus, canvas: Canvas, injector: Injector) {
    super(eventBus, injector, {
      changedEvent: READ_ONLY_CHANGED,
      editRules: EDIT_RULES,
      otherReasons: ["explore"],
      cancelOnLock: ["dragging", "wardleyLabelEditing", "wardleyLinkEditing", "wardleyDrawTool"],
      closeOnLock: ["contextPad", "popupMenu", "wardleyColorPicker"],
    });
    eventBus.on(
      READ_ONLY_CHANGED,
      CONTAINER_MARK_PRIORITY,
      (change: WardleyReadOnlyChangedEvent) => {
        const container = canvas.getContainer();
        const outer = (container.closest(".wardley-container") as HTMLElement | null) ?? container;
        outer.classList.toggle(LOCKED_CLASS, change.reasons.includes(DOCUMENT_LOCK));
      },
    );
  }

  /** The lock of explore mode, which neither marks the palette nor ends with `setReadOnly(false)`. */
  setExploreLock(locked: boolean): void {
    this.setLock("explore", locked);
  }

  /** Whether the canvas is locked, for any reason; false where the editor has no lock. */
  static isReadOnlyIn(injector: Injector): boolean {
    return injector.get<WardleyReadOnly | null>("wardleyReadOnly", false)?.isReadOnly() === true;
  }

  /** Whether `reason` locks the canvas; false where the editor has no lock. */
  static isLockedIn(injector: Injector, reason: WardleyLockReason): boolean {
    return (
      injector.get<WardleyReadOnly | null>("wardleyReadOnly", false)?.isLockedBy(reason) === true
    );
  }
}
