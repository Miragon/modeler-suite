import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type EventBus from "diagram-js/lib/core/EventBus";
import type { FreeArea } from "@miragon/modeler-api";
import {
  collectVocabulary,
  isVocabularyStickyKind,
  suggestLabels,
} from "@miragon/event-storming-schema-model";
import {
  isEventStormingConnection,
  isEventStormingShape,
  type EventStormingConnection,
  type EventStormingShape,
} from "../model/index.js";
import type { EventStormingModeling, NoteAlignment } from "../modeling/index.js";
import { READ_ONLY_CHANGED_EVENT, type EventStormingReadOnly } from "../read-only/index.js";
import {
  EditableCaret,
  isImeCompositionKey,
  isKeyOnHiddenTarget,
} from "@miragon/modeler-diagram-js";
import { LabelSuggestionList, BoardStickies } from "../vocabulary/index.js";
import { NoteEditorDom } from "./note-editor-dom.js";
import { NoteEdit } from "./note-edit.js";
import type { ActiveEdit, SuspendedEdit } from "./active-edit.js";

/**
 * Inline label editing as an HTML overlay, not diagram-js direct editing; commits go through
 * `eventStormingModeling`, so they undo. A sticky is edited in a `<textarea>` (Enter breaks the
 * line, Cmd/Ctrl+Enter or a click outside saves), an arrow in an `<input>` (Enter saves), a note in
 * the WYSIWYG `NoteEdit`.
 */
export default class EventStormingLabelEditing {
  static $inject = [
    "eventBus",
    "canvas",
    "eventStormingModeling",
    "elementRegistry",
    "eventStormingReadOnly",
    "config.eventStormingPalette",
  ];

  private active: ActiveEdit | null = null;
  private suspended: SuspendedEdit | null = null;
  private resumeTimer: ReturnType<typeof setTimeout> | undefined;

  // oxlint-disable-next-line max-params -- didi injects the services by position
  constructor(
    eventBus: EventBus,
    private readonly canvas: Canvas,
    private readonly modeling: EventStormingModeling,
    private readonly elementRegistry?: ElementRegistry,
    private readonly readOnly?: Pick<EventStormingReadOnly, "isReadOnly">,
    private readonly chrome?: { freeArea?: FreeArea | undefined },
  ) {
    eventBus.on(READ_ONLY_CHANGED_EVENT, (event: { readOnly?: boolean }) => {
      if (event.readOnly) this.cancel();
    });
    // Before the canvas tears down (priority 500): a field still open would blur when the
    // container leaves the document, commit onto the destroyed diagram and queue a canvas focus.
    eventBus.on("diagram.destroy", () => {
      clearTimeout(this.resumeTimer);
      this.suspended = null;
      this.cancel();
    });
    eventBus.on("element.dblclick", (event: { element?: unknown }) => {
      if (isEventStormingShape(event.element)) this.activate(event.element);
      else if (isEventStormingConnection(event.element)) this.activateConnection(event.element);
    });
    // Click/drag outside the field = SAVE (not discard). Only Escape discards.
    eventBus.on(["element.mousedown", "drag.init"], () => this.active?.commit());
    // A view change is no edit gesture: a host fits its view while the user types (modeler-api L5),
    // and committing there would write half-typed text. The field follows its element instead.
    eventBus.on("canvas.viewbox.changed", () => this.active?.place());
    // A popup of the editor closes on pan and zoom like every canvas popup (guide §5.13).
    eventBus.on("canvas.viewbox.changing", () => this.active?.closePopup?.());
  }

  /**
   * Takes an open edit down without committing it, for an import that replaces the board: a commit
   * would land on a removed shape. `resumeAfterImport` brings the editor back with the typed text.
   */
  suspend(): void {
    clearTimeout(this.resumeTimer);
    if (!this.active) return;
    this.suspended = this.active.snapshot();
    this.active.cleanup();
  }

  /**
   * Reopens a suspended edit on the element with the same id, or a note's on the note in its place,
   * in the next task, once the host has restored its view around the import.
   */
  resumeAfterImport(): void {
    clearTimeout(this.resumeTimer);
    if (!this.suspended) return;
    this.resumeTimer = setTimeout(() => {
      const edit = this.suspended;
      this.suspended = null;
      if (edit && !this.active) this.resume(edit);
    }, 0);
  }

  private resume(edit: SuspendedEdit): void {
    const element = this.elementRegistry?.get(edit.elementId) ?? this.noteAt(edit.noteCentre);
    if (edit.connection) {
      if (!isEventStormingConnection(element)) return;
      this.activateConnection(element);
    } else {
      if (!isEventStormingShape(element)) return;
      this.activate(element);
    }
    const field = this.active?.field;
    if (!field) return;
    if (field instanceof HTMLTextAreaElement || field instanceof HTMLInputElement) {
      field.value = edit.value;
      if (field instanceof HTMLTextAreaElement) {
        field.rows = Math.max(2, edit.value.split("\n").length);
      }
      field.setSelectionRange(
        edit.selectionStart ?? edit.value.length,
        edit.selectionEnd ?? edit.value.length,
      );
    } else {
      new NoteEditorDom(field).fromMarkdown(edit.value);
      if (edit.align) this.restoreNoteAlign?.(edit.align);
      EditableCaret.toEnd(field);
    }
  }

  /** The note centred on `centre`, within the rounding of the coordinates the DSL writes. */
  private noteAt(centre: { x: number; y: number } | undefined): unknown {
    if (!centre) return undefined;
    return this.elementRegistry?.find(
      (element) =>
        isEventStormingShape(element) &&
        element.eventStormingType === "note" &&
        Math.abs(element.x + element.width / 2 - centre.x) < 1 &&
        Math.abs(element.y + element.height / 2 - centre.y) < 1,
    );
  }

  private restoreNoteAlign: ((align: NoteAlignment) => void) | undefined;

  activate(element: EventStormingShape): void {
    this.active?.commit();
    if (this.readOnly?.isReadOnly()) return;
    if (element.eventStormingType === "drawing") return; // pure geometry, no label
    if (element.eventStormingType === "note") {
      this.activateNote(element);
      return;
    }

    const container = this.canvas.getContainer();
    const field = document.createElement("textarea");
    field.className = "event-storming-label-input event-storming-label-textarea";
    field.value = element.eventStormingLabel ?? "";
    field.rows = Math.max(2, field.value.split("\n").length);
    field.wrap = "off";
    field.style.position = "absolute";
    field.style.transform = "translate(-50%, -50%)";
    // Overlay the editor centered ON the sticky (the text lives inside it — WYSIWYG); this also
    // keeps the field visible for stickies at the viewport edge.
    const place = () => {
      const scale = this.canvas.zoom();
      const vb = this.canvas.viewbox();
      field.style.left = `${(element.x + element.width / 2 - vb.x) * scale}px`;
      field.style.top = `${(element.y + element.height / 2 - vb.y) * scale}px`;
      field.style.width = `${element.width * scale}px`;
    };
    place();
    container.appendChild(field);
    field.focus();
    field.select();
    const suggestions = this.suggestionsFor(element, field);

    let done = false;
    const cleanup = () => {
      if (done) return;
      done = true;
      suggestions?.destroy();
      field.removeEventListener("keydown", onKey as EventListener);
      field.removeEventListener("blur", onBlur);
      field.remove();
      this.active = null;
      this.canvas.restoreFocus?.();
    };
    const commit = () => {
      if (done) return;
      // Enforce metacharacter protection also on RENAME — the DSL references elements by their
      // name; unescaped `->`, `;` or brackets would corrupt arrow/coordinate lines on re-import.
      const value = EventStormingLabelEditing.sanitizeLabel(field.value);
      const changed = value && value !== element.eventStormingLabel;
      cleanup();
      if (!changed) return;
      // Renaming to an EXISTING label is allowed — duplicate labels are legal, the DSL
      // disambiguates via `(id …)` suffixes and `#id` references.
      this.modeling.updateLabel(element, value);
    };
    const onKey = (e: KeyboardEvent) => {
      if (isImeCompositionKey(e) || isKeyOnHiddenTarget(e)) return;
      if (suggestions?.handleKey(e)) return;
      if (e.key === "Escape") {
        e.preventDefault();
        cleanup();
        return;
      }
      if (e.key === "Enter") {
        // Save only with Cmd/Ctrl -> plain Enter inserts a line break (sticky text is multi-line).
        if (!(e.metaKey || e.ctrlKey)) return;
        e.preventDefault();
        commit();
      }
    };
    const onBlur = () => commit();
    field.addEventListener("keydown", onKey as EventListener);
    field.addEventListener("blur", onBlur);

    const snapshot = (): SuspendedEdit => ({
      elementId: element.id,
      connection: false,
      value: field.value,
      selectionStart: field.selectionStart ?? undefined,
      selectionEnd: field.selectionEnd ?? undefined,
    });
    const closePopup = () => suggestions?.close();
    this.active = { field, place, commit, cleanup, snapshot, closePopup };
  }

  /**
   * The suggestion list of a sticky whose kind names the domain: the names the other stickies of
   * that kind use (issue #115). None for hotspots, and none without an element registry.
   */
  private suggestionsFor(
    element: EventStormingShape,
    field: HTMLTextAreaElement,
  ): LabelSuggestionList | undefined {
    const kind = element.eventStormingType;
    const registry = this.elementRegistry;
    if (!registry || !isVocabularyStickyKind(kind)) return undefined;
    return new LabelSuggestionList({
      field,
      container: this.canvas.getContainer(),
      suggest: (typed) =>
        suggestLabels(
          collectVocabulary(new BoardStickies(registry).labelled(element.id)),
          kind,
          typed,
        ).map((term) => term.label),
      onAccept: () => {
        field.rows = Math.max(2, field.value.split("\n").length);
      },
      coveredInsets: () => this.chrome?.freeArea?.insets?.(),
    });
  }

  /**
   * WYSIWYG editing for notes (`NoteEdit`). The committed markdown runs through the same
   * `sanitizeLabel` as the textarea's text, and label and alignment land in one `updateNote`.
   */
  private activateNote(element: EventStormingShape): void {
    const edit = new NoteEdit({
      element,
      canvas: this.canvas,
      onClose: () => {
        this.active = null;
        this.restoreNoteAlign = undefined;
      },
      onCommit: (markdown, align) =>
        this.modeling.updateNote(element, EventStormingLabelEditing.sanitizeLabel(markdown), align),
    });
    this.restoreNoteAlign = (align) => edit.restoreAlign(align);
    this.active = edit.activeEdit();
  }

  /** Edits an arrow's `; annotation`; an empty input clears it. */
  activateConnection(conn: EventStormingConnection): void {
    this.active?.commit();
    if (this.readOnly?.isReadOnly()) return;

    const container = this.canvas.getContainer();
    const first = conn.waypoints[0];
    const last = conn.waypoints[conn.waypoints.length - 1];
    if (!first || !last) return;

    const field = document.createElement("input");
    field.type = "text";
    field.className = "event-storming-label-input";
    field.placeholder = "arrow label";
    field.value = conn.linkLabel ?? "";
    field.style.position = "absolute";
    const place = () => {
      const scale = this.canvas.zoom();
      const vb = this.canvas.viewbox();
      field.style.left = `${((first.x + last.x) / 2 - 60 - vb.x) * scale}px`;
      field.style.top = `${((first.y + last.y) / 2 - 26 - vb.y) * scale}px`;
    };
    place();
    container.appendChild(field);
    field.focus();
    field.select();

    let done = false;
    const cleanup = () => {
      if (done) return;
      done = true;
      field.removeEventListener("keydown", onKey as EventListener);
      field.removeEventListener("blur", onBlur);
      field.remove();
      this.active = null;
      this.canvas.restoreFocus?.();
    };
    const commit = () => {
      if (done) return;
      // Same metacharacter protection as sticky labels: an unescaped `[..]` tuple in the
      // serialized arrow line would be misread as a declaration, silently losing the edge.
      const value = EventStormingLabelEditing.sanitizeLabel(field.value);
      const current = conn.linkLabel ?? "";
      cleanup();
      if (value === current) return;
      this.modeling.setLinkLabel(conn, value || undefined);
    };
    const onKey = (e: KeyboardEvent) => {
      if (isImeCompositionKey(e) || isKeyOnHiddenTarget(e)) return;
      if (e.key === "Escape") {
        e.preventDefault();
        cleanup();
      } else if (e.key === "Enter") {
        e.preventDefault();
        commit();
      }
    };
    const onBlur = () => commit();
    field.addEventListener("keydown", onKey as EventListener);
    field.addEventListener("blur", onBlur);

    const snapshot = (): SuspendedEdit => ({
      elementId: conn.id,
      connection: true,
      value: field.value,
      selectionStart: field.selectionStart ?? undefined,
      selectionEnd: field.selectionEnd ?? undefined,
    });
    this.active = { field, place, commit, cleanup, snapshot };
  }

  cancel(): void {
    this.active?.cleanup();
  }

  /** The edit open right now (its element and the uncommitted text), for hosts and tests. */
  openEdit(): { elementId: string; value: string } | undefined {
    if (!this.active) return undefined;
    const { elementId, value } = this.active.snapshot();
    return { elementId, value };
  }

  /**
   * Defuses what the `.storm` DSL reads as syntax in a name: `->`, `;`, square brackets and comment
   * starters. The comment defusing is the serializer's `escapeText`, so the canvas shows what a
   * save and reload produce. Line breaks stay: the DSL escapes them.
   */
  static sanitizeLabel(raw: string): string {
    return raw
      .replace(/(?<!:)\/\//g, "∕∕") // // starts a line comment (URL `://` stays intact)
      .replace(/\/\*/g, "∕*") // /* starts a block comment
      .replace(/->/g, "→") // -> would be the arrow operator
      .replace(/;/g, ",") // ; separates arrow annotations
      .replace(/\[/g, "(") // [..] would be a coordinate tuple
      .replace(/\]/g, ")")
      .trim();
  }
}
