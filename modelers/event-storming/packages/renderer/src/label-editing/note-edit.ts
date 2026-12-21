import type Canvas from "diagram-js/lib/core/Canvas";
import { isImeCompositionKey, isKeyOnHiddenTarget } from "@miragon/modeler-diagram-js";
import type { EventStormingShape } from "../model/index.js";
import type { NoteAlignment } from "../modeling/index.js";
import { CHROME_SPACING } from "../theme/index.js";
import type { ActiveEdit, SuspendedEdit } from "./active-edit.js";
import {
  NOTE_BULLET_CLASS,
  HORIZONTAL_CYCLE,
  VERTICAL_CYCLE,
  type NoteToolbarAction,
  NoteEditorDom,
} from "./note-editor-dom.js";

/** What a note's edit works on, and whom it tells that it ends. */
export interface NoteEditOptions {
  readonly element: EventStormingShape;
  readonly canvas: Canvas;
  /** Called once as the edit closes, before the canvas takes the focus back. */
  readonly onClose: () => void;
  /** Called after the close with the committed markdown, not yet sanitized, and the alignment. */
  readonly onCommit: (markdown: string, align: NoteAlignment) => void;
}

/**
 * WYSIWYG editing for a note: a contenteditable overlay rendering the markdown subset live
 * (bold/italic/bullets) plus the floating format/alignment toolbar. Commit and cancel work as in
 * the textarea of a sticky (click outside or Cmd/Ctrl+Enter save, Escape discards, plain Enter
 * breaks the line).
 */
export class NoteEdit {
  readonly #element: EventStormingShape;
  readonly #canvas: Canvas;
  readonly #onClose: () => void;
  readonly #onCommit: (markdown: string, align: NoteAlignment) => void;
  readonly #editor: HTMLDivElement;
  readonly #editorDom: NoteEditorDom;
  readonly #toolbar: HTMLElement;
  readonly #editorResize: ResizeObserver | undefined;
  #align: NoteAlignment;
  #done = false;

  // Bold/italic active states follow the caret, not just toolbar clicks.
  readonly #onSelectionChange = (): void => this.#refreshToolbar();
  readonly #onKey = (e: KeyboardEvent): void => this.#handleKey(e);
  readonly #onBlur = (e: FocusEvent): void => {
    // Focus moving INTO the toolbar is not "outside" (its mousedown is prevented, but be
    // safe for keyboard focus and engines that blur anyway).
    if (e.relatedTarget instanceof Node && this.#toolbar.contains(e.relatedTarget)) return;
    this.#commit();
  };
  readonly #onPaste = (e: ClipboardEvent): void => {
    // PLAIN text only — foreign HTML must never enter the DOM the commit reads back.
    e.preventDefault();
    const text = e.clipboardData?.getData("text/plain") ?? "";
    if (text) this.#editorDom.insertPlainText(text);
  };

  constructor({ element, canvas, onClose, onCommit }: NoteEditOptions) {
    this.#element = element;
    this.#canvas = canvas;
    this.#onClose = onClose;
    this.#onCommit = onCommit;
    const container = canvas.getContainer();
    const editor = document.createElement("div");
    editor.className = "event-storming-label-input event-storming-note-editor";
    editor.contentEditable = "true";
    editor.style.position = "absolute";
    editor.style.transform = "translate(-50%, -50%)";
    this.#editor = editor;
    this.#editorDom = new NoteEditorDom(editor);
    this.#editorDom.fromMarkdown(element.eventStormingLabel ?? "");

    this.#align = {
      horizontal: element.alignHorizontal ?? "left",
      vertical: element.alignVertical ?? "top",
    };
    this.#editorDom.applyAlignPreview(this.#align);

    const toolbar = NoteEditorDom.createNoteToolbar(document, (action) => this.#onAction(action));
    toolbar.style.transform = "translate(-50%, -100%)";
    this.#toolbar = toolbar;

    container.appendChild(editor);
    container.appendChild(toolbar);
    this.#place();
    this.#editorResize =
      typeof ResizeObserver === "function"
        ? new ResizeObserver(() => this.#placeToolbar())
        : undefined;
    this.#editorResize?.observe(editor);
    editor.focus();
    this.#editorDom.selectAllContent();

    document.addEventListener("selectionchange", this.#onSelectionChange);
    editor.addEventListener("keydown", this.#onKey as EventListener);
    editor.addEventListener("blur", this.#onBlur as EventListener);
    editor.addEventListener("paste", this.#onPaste as EventListener);

    this.#refreshToolbar();
  }

  /** The edit as the label editing drives it. */
  activeEdit(): ActiveEdit {
    return {
      field: this.#editor,
      place: () => this.#place(),
      commit: () => this.#commit(),
      cleanup: () => this.#cleanup(),
      snapshot: () => this.#snapshot(),
    };
  }

  /** Back to the alignment an edit taken down for an import had. */
  restoreAlign(align: NoteAlignment): void {
    this.#align = align;
    this.#editorDom.applyAlignPreview(align);
    this.#refreshToolbar();
  }

  // The editor's padding and border reach past the note, and the focus ring past the editor: the
  // toolbar keeps the gap of the label suggestions to the editor's own edge, so it covers no part
  // of the ring, also once new lines grow the editor beyond the note.
  #placeToolbar(): void {
    const element = this.#element;
    const scale = this.#canvas.zoom();
    const vb = this.#canvas.viewbox();
    const editorHeight = Math.max(this.#editor.offsetHeight, element.height * scale);
    this.#toolbar.style.left = `${(element.x + element.width / 2 - vb.x) * scale}px`;
    this.#toolbar.style.top = `${
      (element.y + element.height / 2 - vb.y) * scale - editorHeight / 2 - CHROME_SPACING.luecke
    }px`;
  }

  #place(): void {
    const element = this.#element;
    const editor = this.#editor;
    const scale = this.#canvas.zoom();
    const vb = this.#canvas.viewbox();
    editor.style.left = `${(element.x + element.width / 2 - vb.x) * scale}px`;
    editor.style.top = `${(element.y + element.height / 2 - vb.y) * scale}px`;
    // min- (not fixed) box: the editor covers the note's footprint but grows with new lines.
    editor.style.minWidth = `${element.width * scale}px`;
    editor.style.minHeight = `${element.height * scale}px`;
    this.#placeToolbar();
  }

  #buttonOf(action: NoteToolbarAction): HTMLElement | null {
    return this.#toolbar.querySelector<HTMLElement>(`[data-action="${action}"]`);
  }

  #setActive(action: NoteToolbarAction, on: boolean): void {
    const button = this.#buttonOf(action);
    button?.classList.toggle("active", on);
    button?.setAttribute("aria-pressed", String(on));
  }

  #refreshToolbar(): void {
    this.#setActive("note-bold", NoteEdit.#queryCommandState("bold"));
    this.#setActive("note-italic", NoteEdit.#queryCommandState("italic"));
    const lines = this.#editorDom.selectedLineDivs();
    this.#setActive(
      "note-bullet",
      lines.length > 0 && lines.every((line) => line.classList.contains(NOTE_BULLET_CLASS)),
    );
    const horizontal = this.#buttonOf("note-align-horizontal");
    if (horizontal) {
      NoteEditorDom.updateAlignButton(horizontal, "horizontal", this.#align.horizontal);
    }
    const vertical = this.#buttonOf("note-align-vertical");
    if (vertical) NoteEditorDom.updateAlignButton(vertical, "vertical", this.#align.vertical);
  }

  #exec(command: "bold" | "italic"): void {
    // Deprecated but still the only dependency-free selection-formatting primitive for
    // contenteditable; absent in jsdom, hence the guard.
    if (typeof document.execCommand === "function") document.execCommand(command, false);
    this.#refreshToolbar();
  }

  #cycle(axis: "horizontal" | "vertical"): void {
    const align = this.#align;
    this.#align =
      axis === "horizontal"
        ? { ...align, horizontal: NoteEdit.#nextInCycle(HORIZONTAL_CYCLE, align.horizontal) }
        : { ...align, vertical: NoteEdit.#nextInCycle(VERTICAL_CYCLE, align.vertical) };
    this.#editorDom.applyAlignPreview(this.#align);
    this.#refreshToolbar();
  }

  #onAction(action: NoteToolbarAction): void {
    if (action === "note-bold") this.#exec("bold");
    else if (action === "note-italic") this.#exec("italic");
    else if (action === "note-bullet") {
      this.#editorDom.toggleBulletLines();
      this.#refreshToolbar();
    } else this.#cycle(action === "note-align-horizontal" ? "horizontal" : "vertical");
  }

  #cleanup(): void {
    if (this.#done) return;
    this.#done = true;
    this.#editorResize?.disconnect();
    document.removeEventListener("selectionchange", this.#onSelectionChange);
    this.#editor.removeEventListener("keydown", this.#onKey as EventListener);
    this.#editor.removeEventListener("blur", this.#onBlur as EventListener);
    this.#editor.removeEventListener("paste", this.#onPaste as EventListener);
    this.#editor.remove();
    this.#toolbar.remove();
    this.#onClose();
    this.#canvas.restoreFocus?.();
  }

  #commit(): void {
    if (this.#done) return;
    const markdown = this.#editorDom.toMarkdown();
    this.#cleanup();
    this.#onCommit(markdown, this.#align);
  }

  #handleKey(e: KeyboardEvent): void {
    if (isImeCompositionKey(e) || isKeyOnHiddenTarget(e)) return;
    if (e.key === "Escape") {
      e.preventDefault();
      this.#cleanup();
      return;
    }
    if (e.key === "Enter") {
      // Save only with Cmd/Ctrl -> plain Enter inserts a line break (notes are multi-line).
      if (!(e.metaKey || e.ctrlKey)) return;
      e.preventDefault();
      this.#commit();
      return;
    }
    const key = e.key.toLowerCase();
    if ((e.metaKey || e.ctrlKey) && (key === "b" || key === "i")) {
      e.preventDefault();
      this.#exec(key === "b" ? "bold" : "italic");
    }
  }

  #snapshot(): SuspendedEdit {
    const element = this.#element;
    return {
      elementId: element.id,
      connection: false,
      noteCentre: { x: element.x + element.width / 2, y: element.y + element.height / 2 },
      value: this.#editorDom.toMarkdown(),
      align: this.#align,
    };
  }

  static #nextInCycle<T>(cycle: readonly T[], value: T): T {
    return cycle[(cycle.indexOf(value) + 1) % cycle.length]!;
  }

  /** Bold/italic state at the caret — absent in jsdom (the button simply never shows active). */
  static #queryCommandState(command: string): boolean {
    if (typeof document.queryCommandState !== "function") return false;
    try {
      return document.queryCommandState(command);
    } catch {
      return false;
    }
  }
}
