/**
 * In-place label editing: a transparent `<textarea>` over the label, in its font and wrapping, while
 * the drawn label hides. Enter or a click elsewhere commits one undo step, Shift+Enter breaks the
 * line, Escape discards. A change of the view never commits (law L5 of the contract). An import
 * takes an open edit down and reopens it on the element with the same id.
 */

import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type EventBus from "diagram-js/lib/core/EventBus";
import {
  isTtAnnotation,
  isTtElement,
  isTtFlow,
  isTtInteraction,
  type TtElement,
} from "../model/index.js";
import type { TtModeling } from "../modeling/index.js";
import { READ_ONLY_CHANGED_EVENT, type TtReadOnly } from "../read-only/index.js";
import { LabelPlacement, LINE_HEIGHT } from "../draw/index.js";
import { FONT } from "../draw/index.js";
import { isImeCompositionKey, isKeyOnHiddenTarget } from "@miragon/modeler-diagram-js";

/** Canvas marker that hides the rendered label while its editor is open. */
const EDITING_MARKER = "tt-label-editing";

/** Narrow shapes (small interaction glyphs) still get an editor wide enough to type in. */
const MIN_EDITOR_WIDTH = 96;

interface ActiveEdit {
  commit: () => void;
  cleanup: () => void;
  place: () => void;
  snapshot: () => SuspendedEdit;
}

interface SuspendedEdit {
  elementId: string;
  value: string;
  selectionStart: number;
  selectionEnd: number;
}

export default class TtLabelEditing {
  static $inject = ["eventBus", "canvas", "ttModeling", "elementRegistry", "injector"];

  private active: ActiveEdit | null = null;
  private suspended: SuspendedEdit | null = null;
  private resumeTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly readOnly: TtReadOnly | null;

  // oxlint-disable-next-line max-params -- didi injects the services by position
  constructor(
    eventBus: EventBus,
    private readonly canvas: Canvas,
    private readonly modeling: TtModeling,
    private readonly elementRegistry: ElementRegistry,
    injector: { get<T>(name: string, strict?: boolean): T | null },
  ) {
    this.readOnly = injector.get<TtReadOnly>("ttReadOnly", false);
    eventBus.on("element.dblclick", (event: { element?: unknown }) => {
      if (isTtElement(event.element)) this.activate(event.element);
    });
    // Any click or drag outside the editor commits (only Escape discards); a pan starts with one.
    eventBus.on(["element.mousedown", "drag.init"], () => this.active?.commit());
    eventBus.on("canvas.viewbox.changed", () => this.active?.place());
    // An import that bypasses suspend() still must not apply a pending edit to a removed element.
    eventBus.on("import.render.start", () => this.cancel());
    eventBus.on(READ_ONLY_CHANGED_EVENT, (event: { readOnly?: boolean }) => {
      if (event.readOnly) this.cancel();
    });
    // A field still open would blur and commit onto the destroyed diagram.
    eventBus.on("diagram.destroy", () => {
      clearTimeout(this.resumeTimer);
      this.suspended = null;
      this.cancel();
    });
  }

  /** Takes an open edit down without a commit: the import is about to remove its element. */
  suspend(): void {
    clearTimeout(this.resumeTimer);
    if (!this.active) return;
    this.suspended = this.active.snapshot();
    this.active.cleanup();
  }

  /** In the next task, so the host's work around the import (its view, the focus) is done first. */
  resumeAfterImport(): void {
    clearTimeout(this.resumeTimer);
    if (!this.suspended) return;
    this.resumeTimer = setTimeout(() => {
      const edit = this.suspended;
      this.suspended = null;
      if (!edit || this.active) return;
      const element = this.elementRegistry.get(edit.elementId);
      if (!isTtElement(element)) return;
      this.activate(element, edit);
    }, 0);
  }

  /** The edit open right now (its element and the uncommitted text), for hosts and tests. */
  openEdit(): { elementId: string; value: string } | undefined {
    if (!this.active) return undefined;
    const { elementId, value } = this.active.snapshot();
    return { elementId, value };
  }

  activate(element: TtElement, resumed?: SuspendedEdit): void {
    this.active?.commit();
    if (this.readOnly?.isReadOnly()) return;

    const layout = new LabelPlacement(element).layout();
    const centred = layout.align === "center";
    const width = centred ? Math.max(layout.box.width, MIN_EDITOR_WIDTH) : layout.box.width;
    const left = element.x + layout.box.x + (layout.box.width - width) / 2;

    const editor = document.createElement("textarea");
    editor.className = "tt-label-editor";
    editor.value = resumed ? resumed.value : (element.ttLabel ?? "");
    editor.rows = 1;
    editor.setAttribute("aria-label", TtLabelEditing.editorName(element));
    Object.assign(editor.style, {
      fontFamily: FONT.family,
      fontWeight: layout.fontWeight,
      letterSpacing: layout.letterSpacingEm ? `${layout.letterSpacingEm}em` : "normal",
      lineHeight: String(LINE_HEIGHT),
      color: layout.fill,
      textAlign: centred ? "center" : "left",
    });

    let top = 0;
    let boxHeight = 0;
    const fitToContent = () => {
      editor.style.height = "0px";
      const contentHeight = editor.scrollHeight;
      editor.style.height = `${centred ? contentHeight : Math.max(contentHeight, boxHeight)}px`;
      editor.style.top = `${centred ? top + (boxHeight - contentHeight) / 2 : top}px`;
    };
    const place = () => {
      const scale = this.canvas.zoom();
      const viewbox = this.canvas.viewbox();
      top = (element.y + layout.box.y - viewbox.y) * scale;
      boxHeight = layout.box.height * scale;
      Object.assign(editor.style, {
        left: `${(left - viewbox.x) * scale}px`,
        width: `${width * scale}px`,
        fontSize: `${layout.fontSize * scale}px`,
      });
      fitToContent();
    };

    this.canvas.getContainer().appendChild(editor);
    this.canvas.addMarker(element, EDITING_MARKER);
    place();
    editor.focus();
    if (resumed) editor.setSelectionRange(resumed.selectionStart, resumed.selectionEnd);
    else editor.select();

    let done = false;
    const cleanup = () => {
      if (done) return;
      done = true;
      editor.removeEventListener("keydown", onKey);
      editor.removeEventListener("input", fitToContent);
      editor.removeEventListener("blur", onBlur);
      editor.remove();
      if (this.elementRegistry.get(element.id) === element) {
        this.canvas.removeMarker(element, EDITING_MARKER);
      }
      this.active = null;
      // Removing the focused field drops the focus to the page; the canvas takes it back.
      this.canvas.restoreFocus();
    };
    const commit = () => {
      if (done) return;
      const value = editor.value.trim();
      const changed = value !== (element.ttLabel ?? "");
      cleanup();
      if (changed) this.modeling.updateLabel(element, value);
    };
    const onKey = (e: KeyboardEvent) => {
      if (isImeCompositionKey(e) || isKeyOnHiddenTarget(e)) return;
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        commit();
        this.canvas.focus();
      } else if (e.key === "Escape") {
        e.preventDefault();
        cleanup();
        this.canvas.focus();
      }
    };
    const onBlur = () => commit();
    editor.addEventListener("keydown", onKey);
    editor.addEventListener("input", fitToContent);
    editor.addEventListener("blur", onBlur);

    const snapshot = (): SuspendedEdit => ({
      elementId: element.id,
      value: editor.value,
      selectionStart: editor.selectionStart,
      selectionEnd: editor.selectionEnd,
    });
    this.active = { commit, cleanup, place, snapshot };
  }

  cancel(): void {
    this.active?.cleanup();
  }

  private static editorName(element: TtElement): string {
    if (isTtAnnotation(element)) return "Annotation text";
    if (isTtInteraction(element)) return "Interaction label";
    if (isTtFlow(element)) return "Flow label";
    return "Team name";
  }
}
