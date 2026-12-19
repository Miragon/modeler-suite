import type EventBus from "diagram-js/lib/core/EventBus";
import type EditorActions from "diagram-js/lib/features/editor-actions/EditorActions";
import type Palette from "diagram-js/lib/features/palette/Palette";
import type { PaletteEntries } from "diagram-js/lib/features/palette/PaletteProvider";
import type { Injector } from "didi";
import { EditLock, type ReadOnlyOptions } from "@miragon/modeler-diagram-js";
import type { StoryClientState } from "../model/index.js";

/**
 * Fired with `{ readOnly, shown, reasons }` whenever the lock changes, and once more when the marks
 * of a lock set with `delayMs` show.
 */
export const READ_ONLY_CHANGED_EVENT = "domainStory.readOnly.changed";

/** How long the marks of the lock wait (default 0); the lock itself holds at once. */
export type StoryReadOnlyOptions = ReadOnlyOptions;

/** The kit's lock priority, above every rule of egon-core and diagram-js, so the palette's veto wins. */
const LOCK_PRIORITY = 5000;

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
  "elements.align",
  "elements.distribute",
  "element.autoResize",
];

/** The editor actions that leave the story as it is: selection, the lasso and hand tools, copy, the view. */
const ACTIONS_UNDER_THE_LOCK: ReadonlySet<string> = new Set([
  "selectElements",
  "lassoTool",
  "handTool",
  "copy",
  "stepZoom",
  "zoom",
  "moveCanvas",
]);

/** The palette entries that leave the story as it is. */
const ENTRIES_UNDER_THE_LOCK: ReadonlySet<string> = new Set(["lasso-tool", "hand-tool"]);

interface Opener {
  open(element: unknown): void;
}

/**
 * Locks every edit on the canvas while the document behind it cannot be saved from the canvas (an
 * invalid or read-only file in an IDE host, guide §13.5), and holds a viewer read-only for good:
 * the kit's `EditLock` vetoes move, resize, create, connect, reconnect, waypoints and delete, the
 * context pad, the label editor and paste; this lock adds egon-core's activity popup, the
 * palette's creating entries and the editing keys. Selection, lasso, hand, zoom, copy and export
 * keep working. egon-core builds an editor session anew for an import it cannot apply in place, so
 * the lock lives in the client's shared state and a new session's lock starts from it.
 */
export default class StoryReadOnly extends EditLock {
  static override $inject = ["eventBus", "injector", "domainStoryClientState"];

  #locking = false;

  constructor(
    bus: EventBus,
    private readonly injector: Injector,
    private readonly state: StoryClientState,
  ) {
    super(bus, injector, {
      changedEvent: READ_ONLY_CHANGED_EVENT,
      editRules: EDIT_RULES,
      vetoedEvents: [
        "copyPaste.pasteElements",
        "directEditing.activate.allowed",
        "contextPad.open.allowed",
      ],
      cancelOnLock: ["directEditing", "dragging"],
      closeOnLock: ["popupMenu", "contextPad", "domainStoryNumberingUi"],
    });
    bus.on("palette.trigger", LOCK_PRIORITY, (event: { entry?: unknown }) =>
      this.isReadOnly() && !ENTRIES_UNDER_THE_LOCK.has(this.paletteEntryId(event.entry))
        ? false
        : undefined,
    );
    this.guardEditorActions();
    this.guardOpener("domainStoryNumberingUi");
    if (state.readOnly) super.setReadOnly(true);
  }

  /** The shared state decides; while this session locks, its own reason counts as well. */
  override isReadOnly(): boolean {
    return this.state.readOnly || (this.#locking && super.isReadOnly());
  }

  /** Locks or unlocks at once, in every session of the client; a viewer stays locked. */
  override setReadOnly(readOnly: boolean, options?: StoryReadOnlyOptions): void {
    if (!readOnly && !this.state.lockedForGood) {
      this.state.readOnly = false;
      super.setReadOnly(false, options);
      return;
    }
    this.#locking = true;
    try {
      super.setReadOnly(true, options);
    } finally {
      this.#locking = false;
    }
    this.state.readOnly = true;
  }

  /** Every key the canvas binds ends in an editor action, so the actions are where keys are vetoed. */
  private guardEditorActions(): void {
    const editorActions = this.injector.get<EditorActions>("editorActions", false);
    if (!editorActions) return;
    const trigger = editorActions.trigger.bind(editorActions);
    editorActions.trigger = (action: string, options?: unknown) =>
      this.isReadOnly() && !ACTIONS_UNDER_THE_LOCK.has(action)
        ? undefined
        : trigger(action, options);
  }

  /** egon-core's activity popup opens on a double-click and the E key, past the rules. */
  private guardOpener(name: string): void {
    const opener = this.injector.get<Partial<Opener>>(name, false);
    if (typeof opener?.open !== "function") return;
    const open = opener.open.bind(opener);
    (opener as Opener).open = (element: unknown) => {
      if (!this.isReadOnly()) open(element);
    };
  }

  /**
   * `palette.trigger` carries the entry's definition, not its id. It is the one the palette drew,
   * which `getEntries()` would build anew, so the drawn entries are read.
   */
  private paletteEntryId(entry: unknown): string {
    const palette = this.injector.get<Palette & { _entries?: PaletteEntries }>("palette", false);
    const entries = palette?._entries ?? {};
    return Object.keys(entries).find((id) => entries[id] === entry) ?? "";
  }
}
