import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type EventBus from "diagram-js/lib/core/EventBus";
import type ContextPad from "diagram-js/lib/features/context-pad/ContextPad";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type { Injector } from "didi";
import {
  isWardleyConnection,
  isWardleyShape,
  type WardleyConnection,
  type WardleyShape,
} from "../model/index.js";
import type { WardleyModeling } from "../modeling/index.js";
import type { WardleyElementFactory } from "../elements/index.js";
import { FieldErrorCaption } from "./fieldError.js";
import { NameField } from "./NameField.js";
import { WardleyReadOnly } from "../read-only/index.js";
import { focusCanvasWithoutRing, InputModality, isKeyOnHiddenTarget } from "../a11y/index.js";
import { isImeCompositionKey, LazyCanvasContext } from "@miragon/modeler-diagram-js";

/** How an edit ends: Enter/Cmd+Enter (can be refused) or focus leaving the field (cannot). */
type CommitTrigger = "enter" | "outside";

interface ActiveEdit {
  elementId: string;
  field: HTMLInputElement | HTMLTextAreaElement;
  /** Saves the current value and closes (for Enter, blur, click outside). */
  commit: (trigger: CommitTrigger) => void;
  /** Discards and closes (only for Escape). */
  cleanup: () => void;
  /** Places the field over its element again after the view changed. */
  relayout: () => void;
  connection?: boolean;
}

/** Text selection (caret when start = end) inside an editor field. */
export interface FieldSelection {
  start: number;
  end: number;
}

/** Snapshot of an open name editor (hosts use it to survive a re-import). */
export interface ActiveLabelEdit {
  elementId: string;
  value: string;
  /** Where the caret or text selection was. */
  selection?: FieldSelection;
  /** A link annotation or flow value editor instead of a name editor. */
  connection?: boolean;
}

export interface ActivateOptions {
  /** Initial field content instead of the element's current label (e.g. restoring an edit). */
  value?: string;
  /** Caret or selection to restore; without it the whole text is selected. */
  selection?: FieldSelection;
}

/** Fired when a name was changed to a free variant because the requested one is taken. */
export interface LabelDeduplicatedEvent {
  element: WardleyShape;
  requested: string;
  applied: string;
}

/** Canvas marker while editing — CSS hides the name label so the field replaces it. */
const EDITING_MARKER = "wardley-label-editing";

/** Regions are unlabelled like in OWM (title = kind) and drawings have no text at all. */
const NOT_EDITABLE: ReadonlySet<string> = new Set(["attitude", "drawing"]);

/** Below diagram-js's own `shape.changed` listener, which redraws the element. */
const AFTER_REDRAW_PRIORITY = 500;

const NOTE_EDIT_HINT = "Cmd/Ctrl+Enter to save · Esc to cancel";

/** U+2216, the look-alike of `\`, as U+2215 is the DSL's look-alike of `/`. */
const SET_MINUS = "∖";

/**
 * Custom inline label editing as an HTML overlay (deliberately not diagram-js direct-editing, §8.5).
 * The field sits exactly over the label it replaces (which is hidden meanwhile), scales with the
 * zoom and grows with its content. Commit goes through `wardleyModeling.updateLabel` ->
 * commandStack (undo, P4). Notes are edited in a `<textarea>` over the note itself (Enter = line
 * break, Cmd/Ctrl+Enter or click outside = save); every other name in a `<textarea>` over its label
 * (Enter = save, Shift+Enter = line break). Escape always discards.
 */
export default class WardleyLabelEditing {
  static $inject = [
    "eventBus",
    "canvas",
    "elementRegistry",
    "wardleyModeling",
    "wardleyElementFactory",
    "injector",
  ];

  private active: ActiveEdit | null = null;
  private relayoutPending = false;
  private readonly contextPad: ContextPad | null;
  private readonly selection: Selection | null;
  private readonly locked: () => boolean;
  private readonly lastInteractionWasPointer: () => boolean;
  private readonly measureContext = new LazyCanvasContext();

  // oxlint-disable-next-line max-params -- didi injects the services by position
  constructor(
    private readonly eventBus: EventBus,
    private readonly canvas: Canvas,
    private readonly elementRegistry: ElementRegistry,
    private readonly modeling: WardleyModeling,
    private readonly factory: WardleyElementFactory,
    injector: Injector,
  ) {
    const inputModality = new InputModality(document);
    this.lastInteractionWasPointer = () => inputModality.lastWasPointer();
    eventBus.on("diagram.destroy", () => inputModality.dispose());
    this.contextPad = injector.get<ContextPad | null>("contextPad", false) ?? null;
    this.selection = injector.get<Selection | null>("selection", false) ?? null;
    this.locked = () => WardleyReadOnly.isReadOnlyIn(injector);

    eventBus.on("element.dblclick", (event: { element?: unknown }) => {
      if (isWardleyShape(event.element)) this.activate(event.element);
      else if (isWardleyConnection(event.element)) this.activateConnection(event.element);
    });
    // Click or drag outside the field = SAVE (not discard). Only Escape discards.
    eventBus.on(["element.mousedown", "drag.init"], () => this.active?.commit("outside"));
    // A view change is no gesture of the user's: a host restores the view after a peer's re-import
    // and refits when its chrome changes, and committing then would write the half-typed name into
    // the shared document (modeler-api L5). The field follows the element instead.
    eventBus.on("canvas.viewbox.changing", () => this.relayoutAfterViewChange());
    eventBus.on("canvas.viewbox.changed", () => this.active?.relayout());
    // A redraw of the edited element (a host resizing the map while the field is open) moves it
    // without a view change; the priority waits for the redraw.
    eventBus.on(
      ["shape.changed", "connection.changed"],
      AFTER_REDRAW_PRIORITY,
      (event: { element?: { id?: string } }) => {
        if (this.active && event.element?.id === this.active.elementId) this.active.relayout();
      },
    );
    // The edited element vanished (delete, re-import): nothing left to save into.
    eventBus.on(["shape.remove", "connection.remove"], (event: { element?: { id?: string } }) => {
      if (this.active && event.element?.id === this.active.elementId) this.cancel();
    });
    eventBus.on("diagram.destroy", () => this.cancel());
  }

  /**
   * Opens the in-place name editor for `element` (no-op for regions and drawings, and for an
   * element an import has replaced).
   */
  activate(element: WardleyShape, options: ActivateOptions = {}): void {
    if (!isWardleyShape(element) || NOT_EDITABLE.has(element.wardleyType) || this.locked()) return;
    // A caller of the Modeler's own `importDSL` or `importMap` that re-imports from the change
    // listener of a create with the pointer has replaced the new shape by the time the editor opens
    // after the drop (the collaborative `importText` waits for the drop instead), and a name typed
    // into it would commit onto the removed shape.
    if (this.elementRegistry.get(element.id) !== element) return;
    this.active?.commit("outside");

    const container = this.canvas.getContainer();
    const isNote = element.wardleyType === "note";
    const openedByPointer = this.lastInteractionWasPointer();
    const requiresUniqueName = this.factory.isLinkable(element.wardleyType);
    const nameField = new NameField(
      {
        element,
        canvas: this.canvas,
        elementRegistry: this.elementRegistry,
        measureContext: this.measureContext,
      },
      options.value ?? element.wardleyLabel ?? "",
    );
    const { field } = nameField;
    const hint = isNote
      ? WardleyLabelEditing.#createCaption("wardley-label-hint", NOTE_EDIT_HINT)
      : undefined;
    const layout = () => nameField.layout([error.caption, hint]);
    const error = new FieldErrorCaption(container, field, `wardley-label-error-${element.id}`, () =>
      layout(),
    );
    const showDuplicateError = (requested: string) => {
      error.show(WardleyLabelEditing.#duplicateNameMessage(requested));
      field.select();
    };
    const clearError = () => error.clear();

    this.contextPad?.close();
    this.canvas.addMarker(element, EDITING_MARKER);
    container.appendChild(field);
    if (hint) container.appendChild(hint);
    layout();
    WardleyLabelEditing.focusField(field, options);

    let done = false;
    const cleanup = () => {
      if (done) return;
      done = true;
      field.removeEventListener("keydown", onKey as EventListener);
      field.removeEventListener("blur", onBlur);
      field.removeEventListener("input", onInput);
      field.remove();
      hint?.remove();
      error.clear();
      this.canvas.removeMarker(element, EDITING_MARKER);
      nameField.restoreLabels();
      this.active = null;
    };
    const commit = (trigger: CommitTrigger) => {
      if (done) return;
      // Enforce metacharacter protection also on RENAME — the DSL references elements by their
      // name; unescaped `->`, `;` or brackets would corrupt edge/coordinate lines on re-import.
      const requested = WardleyLabelEditing.#sanitizeLabel(field.value, requiresUniqueName);
      if (!requested || requested === element.wardleyLabel) {
        cleanup();
        return;
      }
      // Duplicate names would collapse nodes on the DSL round-trip (arrows disappear). On Enter the
      // user can still fix it, so refuse; when focus leaves, fall back to a free variant and tell
      // the host. Notes and other unreferenced elements may repeat (e.g. several "Risk" hints).
      const applied = requiresUniqueName
        ? this.factory.uniqueLabel(requested, element.id)
        : requested;
      if (applied !== requested && trigger === "enter") {
        showDuplicateError(requested);
        return;
      }
      cleanup();
      this.#saveName(element, requested, applied);
    };
    const onKey = (e: KeyboardEvent) => {
      if (isImeCompositionKey(e) || isKeyOnHiddenTarget(e)) return;
      if (e.key === "Escape") {
        e.preventDefault();
        cleanup();
        this.returnToCanvas(element, openedByPointer);
        return;
      }
      if (e.key === "Enter") {
        // Note: save only with Cmd/Ctrl -> otherwise line break. Others: Enter saves, Shift+Enter
        // breaks the line.
        if (isNote ? !(e.metaKey || e.ctrlKey) : e.shiftKey) return;
        e.preventDefault();
        commit("enter");
        if (done) this.returnToCanvas(element, openedByPointer);
      }
    };
    const onInput = () => {
      clearError();
      layout();
    };
    const onBlur = () => commit("outside");
    field.addEventListener("keydown", onKey as EventListener);
    field.addEventListener("blur", onBlur);
    field.addEventListener("input", onInput);

    const relayout = () => {
      if (done) return;
      nameField.remeasure();
      layout();
    };

    this.active = { elementId: element.id, field, commit, cleanup, relayout };
  }

  /**
   * Inline editing for connections: a flow edits its value (`+'value'>`), a dependency its
   * `; annotation` text. An empty input clears the field. Undo-safe via `WardleyModeling.setConnectionText`.
   */
  activateConnection(conn: WardleyConnection, options: ActivateOptions = {}): void {
    if (this.locked()) return;
    this.active?.commit("outside");

    const container = this.canvas.getContainer();
    if (conn.waypoints.length < 1) return;
    const isFlow = conn.wardleyType === "flow";
    const openedByPointer = this.lastInteractionWasPointer();

    const field = document.createElement("input");
    field.type = "text";
    field.className = "wardley-label-input";
    field.placeholder = isFlow ? "flow value (e.g. $0.10)" : "link annotation";
    field.value = options.value ?? (isFlow ? conn.flowValue : conn.linkLabel) ?? "";
    field.style.position = "absolute";
    const place = () => {
      // Read afresh: a redraw of the connection replaces its waypoints.
      const first = conn.waypoints[0];
      const last = conn.waypoints[conn.waypoints.length - 1];
      if (!first || !last) return;
      const scale = this.canvas.zoom();
      const viewbox = this.canvas.viewbox();
      field.style.left = `${((first.x + last.x) / 2 - 60 - viewbox.x) * scale}px`;
      field.style.top = `${((first.y + last.y) / 2 - 26 - viewbox.y) * scale}px`;
    };
    place();
    container.appendChild(field);
    WardleyLabelEditing.focusField(field, options);

    let done = false;
    const cleanup = () => {
      if (done) return;
      done = true;
      field.removeEventListener("keydown", onKey as EventListener);
      field.removeEventListener("blur", onBlur);
      field.remove();
      this.active = null;
    };
    const commit = () => {
      if (done) return;
      // Defuse DSL metacharacters: `'` delimits the flow value, `;` starts the annotation.
      const value = field.value.replace(/'/g, "’").replace(/;/g, ",").trim();
      const current = (isFlow ? conn.flowValue : conn.linkLabel) ?? "";
      cleanup();
      if (value === current) return;
      this.modeling.setConnectionText(conn, value);
    };
    const onKey = (e: KeyboardEvent) => {
      if (isImeCompositionKey(e) || isKeyOnHiddenTarget(e)) return;
      if (e.key === "Escape") {
        e.preventDefault();
        cleanup();
        this.returnToCanvas(conn, openedByPointer);
      } else if (e.key === "Enter") {
        e.preventDefault();
        commit();
        this.returnToCanvas(conn, openedByPointer);
      }
    };
    const onBlur = () => commit();
    field.addEventListener("keydown", onKey as EventListener);
    field.addEventListener("blur", onBlur);

    const relayout = () => {
      if (!done) place();
    };
    this.active = { elementId: conn.id, field, commit, cleanup, relayout, connection: true };
  }

  /** Writes the name; a free variant of the requested one tells the host. */
  #saveName(element: WardleyShape, requested: string, applied: string): void {
    this.modeling.updateLabel(element, applied);
    if (applied === requested) return;
    this.eventBus.fire("wardley.label.deduplicated", {
      element,
      requested,
      applied,
    } satisfies LabelDeduplicatedEvent);
  }

  /** Discards the open edit (if any) without saving. */
  cancel(): void {
    this.active?.cleanup();
  }

  /** `canvas.viewbox.changing` fires before the change, and `changed` waits 300ms under `deferUpdate`. */
  private relayoutAfterViewChange(): void {
    if (!this.active || this.relayoutPending) return;
    this.relayoutPending = true;
    queueMicrotask(() => {
      this.relayoutPending = false;
      this.active?.relayout();
    });
  }

  /**
   * Saves the open edit (if any) as if focus had left the field, e.g. before the host saves or
   * exports the map, so the file contains the text the user sees.
   */
  commitActiveEdit(): void {
    this.active?.commit("outside");
  }

  /** The open editor's element and current (unsaved) text, or null when nothing is edited. */
  getActiveEdit(): ActiveLabelEdit | null {
    if (!this.active) return null;
    const { elementId, field, connection } = this.active;
    return {
      elementId,
      value: field.value,
      selection: { start: field.selectionStart ?? 0, end: field.selectionEnd ?? 0 },
      ...(connection ? { connection } : {}),
    };
  }

  /**
   * After Enter/Escape the removed field leaves focus on <body>; hand it back to the canvas so
   * keyboard users keep their place, and bring back the context pad a name editor had closed.
   */
  private returnToCanvas(
    element: WardleyShape | WardleyConnection,
    openedByPointer: boolean,
  ): void {
    // A name typed after a click or placement must not leave a keyboard focus ring around the
    // whole viewport; an editor opened from the keyboard (F2, Enter) keeps the visible ring. Right
    // away, not on the next task: the canvas takes keys only while it has the focus, so the next
    // key (N for a note after naming a component) would otherwise go to <body>.
    if (openedByPointer) focusCanvasWithoutRing(this.canvas);
    else this.canvas.focus();
    const selected = this.selection?.get() ?? [];
    if (selected.length === 1 && selected[0] === element) this.contextPad?.open(element);
  }

  /**
   * A field the user opens selects its whole text; a field reopened by a re-import keeps the caret
   * and selection the user had, so the next key does not replace what was typed.
   */
  static focusField(field: HTMLInputElement | HTMLTextAreaElement, options: ActivateOptions): void {
    field.focus();
    if (options.selection) {
      const length = field.value.length;
      field.setSelectionRange(
        Math.min(options.selection.start, length),
        Math.min(options.selection.end, length),
      );
    } else {
      field.select();
    }
  }

  static #duplicateNameMessage(name: string): string {
    return `“${name}” already exists. Names must be unique because links refer to them.`;
  }

  /**
   * Defuses DSL metacharacters in labels: in the OWM DSL, names double as references —
   * `->`, `;` and square brackets would corrupt edge/coordinate lines on re-import. Line breaks stay
   * (the DSL writes them as `\n`); leading and trailing ones go with the other whitespace. A name's
   * backslash before "n" (`C:\new`) would read back as a line break and could then collide with a
   * name that holds a real one, so it becomes a look-alike. Notes and annotations keep it: nothing
   * refers to them, so a break there only changes how they look.
   */
  static #sanitizeLabel(raw: string, isName: boolean): string {
    const label = raw
      .replace(/\r\n?/g, "\n")
      .replace(/->/g, "→") // -> would be the edge operator
      .replace(/;/g, ",") // ; separates link annotations
      .replace(/\[/g, "(") // [..] would be a coordinate tuple
      .replace(/\]/g, ")")
      .trim();
    return isName ? label.replace(/\\(?=n)/g, SET_MINUS) : label;
  }

  static #createCaption(className: string, text: string): HTMLElement {
    const caption = document.createElement("div");
    caption.className = `wardley-label-caption ${className}`;
    caption.textContent = text;
    return caption;
  }
}
