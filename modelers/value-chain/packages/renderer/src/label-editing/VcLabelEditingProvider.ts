import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type EventBus from "diagram-js/lib/core/EventBus";
import type { Element } from "diagram-js/lib/model/Types";
import { ShapeGeometry } from "../draw/index.js";
import { FONT, LABEL_PADDING } from "../draw/index.js";
import { isOrgUnit, isVcShape, type VcShape } from "../model/index.js";
import type { VcModeling } from "../modeling/index.js";
import { isKeyOnHiddenTarget } from "@miragon/modeler-diagram-js";

interface DirectEditingLike {
  registerProvider(provider: unknown): void;
  activate(element: Element): boolean;
  isActive(element?: Element): boolean;
  complete(): void;
  cancel(): void;
  getValue(): string;
  /** diagram-js-direct-editing internals: the edit open right now and its text box. */
  _active?: { element: Element; context: EditingContext } | null;
  _textbox?: {
    parent: HTMLElement;
    content: HTMLElement;
    /** Bound to the text box's field on every activation. */
    keyHandler: (event: KeyboardEvent) => void;
  };
}

interface EditingContext {
  bounds: { x: number; y: number; width: number; height: number };
  text: string;
  style?: Record<string, string>;
  options?: Record<string, unknown>;
}

/** A label edit open right now: the element and the text typed so far, not yet committed. */
export interface OpenLabelEdit {
  element: VcShape;
  text: string;
}

/** An open edit taken down for an import: the id of its element and the uncommitted text. */
interface SuspendedEdit {
  elementId: string;
  text: string;
}

/**
 * In-place label editing (double click or E), committed through the command stack. Only the
 * user's own gestures commit; a view change moves the open edit along, and an import reopens it on
 * the element with the same id, with the typed text, when that is still there.
 */
export default class VcLabelEditingProvider {
  static $inject = ["directEditing", "canvas", "eventBus", "vcModeling", "elementRegistry"];

  private suspended: SuspendedEdit | null = null;
  private resumeTimer: ReturnType<typeof setTimeout> | undefined;

  // oxlint-disable-next-line max-params -- didi injects the services by position
  constructor(
    private readonly directEditing: DirectEditingLike,
    private readonly canvas: Canvas,
    eventBus: EventBus,
    private readonly vcModeling: VcModeling,
    private readonly elementRegistry: ElementRegistry,
  ) {
    directEditing.registerProvider(this);
    VcLabelEditingProvider.leaveKeysOnHiddenBoxToPage(directEditing);

    eventBus.on("element.dblclick", (event: { element?: Element }) => {
      if (event.element && isVcShape(event.element)) {
        directEditing.activate(event.element);
      }
    });

    // After the default handlers at priority 1000 have created the shape.
    eventBus.on("autoPlace.end", 500, (event: { shape?: Element }) => {
      this.editAppended(event.shape);
    });
    eventBus.on(
      "create.end",
      500,
      (event: { context: { source?: Element; shape?: Element; canExecute?: unknown } }) => {
        const { source, shape, canExecute } = event.context;
        if (source && canExecute) {
          this.editAppended(shape);
        }
      },
    );

    eventBus.on(["element.mousedown", "drag.init", "autoPlace.start", "popupMenu.open"], () => {
      if (directEditing.isActive()) {
        directEditing.complete();
      }
    });

    // A host's view change must not commit half-typed input (contract L5), so the edit stays open.
    eventBus.on("canvas.viewbox.changed", () => this.followView());

    // An undo or redo may have removed the element: discard, never commit.
    eventBus.on("commandStack.changed", () => {
      if (directEditing.isActive()) {
        directEditing.cancel();
      }
    });

    // Before the canvas tears down: a field still open would commit onto the destroyed diagram.
    eventBus.on("diagram.destroy", 1500, () => {
      clearTimeout(this.resumeTimer);
      this.suspended = null;
      if (directEditing.isActive()) {
        directEditing.cancel();
      }
    });
  }

  /** The edit open right now, or undefined. */
  openEdit(): OpenLabelEdit | undefined {
    const element = this.directEditing._active?.element;
    if (!this.directEditing.isActive() || !isVcShape(element)) {
      return undefined;
    }
    return { element, text: this.directEditing.getValue() };
  }

  /**
   * Takes an open edit down without committing it, for an import that removes its element;
   * `resumeAfterImport` brings it back with the typed text.
   */
  suspend(): void {
    clearTimeout(this.resumeTimer);
    const open = this.openEdit();
    if (!open) {
      return;
    }
    this.suspended = { elementId: open.element.id, text: open.text };
    this.directEditing.cancel();
  }

  /**
   * Reopens a suspended edit on the element with the same id, if there is one, in the next task:
   * after the view and selection the host restores around the import.
   */
  resumeAfterImport(): void {
    clearTimeout(this.resumeTimer);
    if (!this.suspended) {
      return;
    }
    this.resumeTimer = setTimeout(() => {
      const edit = this.suspended;
      this.suspended = null;
      if (edit && !this.directEditing.isActive()) {
        this.resume(edit);
      }
    }, 0);
  }

  /**
   * Opens on the shape the diagram holds now, or not at all: a synchronous `importDocument` from the
   * append's change listener has replaced the appended shape.
   */
  private editAppended(appended: Element | undefined): void {
    const live = appended && this.elementRegistry.get(appended.id);
    if (isVcShape(live)) {
      this.directEditing.activate(live);
    }
  }

  private resume(edit: SuspendedEdit): void {
    const element = this.elementRegistry.get(edit.elementId);
    if (!isVcShape(element) || !this.directEditing.activate(element)) {
      return;
    }
    const content = this.directEditing._textbox?.content;
    if (!content) {
      return;
    }
    content.innerText = edit.text;
    const selection = content.ownerDocument.getSelection();
    selection?.selectAllChildren(content);
    selection?.collapseToEnd();
  }

  /** Puts the open text box over its element again in the current view, with the typed text. */
  private followView(): void {
    const active = this.directEditing._active;
    const textbox = this.directEditing._textbox;
    if (!active || !textbox) {
      return;
    }
    const context = this.activate(active.element);
    if (!context) {
      return;
    }
    const { x, y, width, height } = context.bounds;
    Object.assign(textbox.parent.style, {
      left: `${x}px`,
      top: `${y}px`,
      width: `${width}px`,
      height: `${height}px`,
    });
    textbox.content.style.fontSize = context.style?.["fontSize"] ?? "";
    // complete() compares the box against this to tell an edit from a mere look at the label.
    active.context.bounds = context.bounds;
  }

  activate(element: Element): EditingContext | undefined {
    if (!isVcShape(element)) {
      return undefined;
    }
    const shape = element;
    const bbox = this.canvas.getAbsoluteBBox(shape);
    const zoom = this.canvas.zoom();
    const rawInset = isOrgUnit(shape)
      ? LABEL_PADDING + 5
      : new ShapeGeometry(shape.width, shape.height).labelInset();
    const inset = rawInset * zoom;

    const bounds = {
      x: bbox.x + inset,
      y: bbox.y,
      width: bbox.width - inset * 2,
      height: bbox.height,
    };

    // The text box writes inline styles; the empty `outline` drops its `none`, which would beat the
    // focus ring of value-chain.css.
    const style = {
      fontFamily: FONT.family,
      fontSize: `${FONT.size * zoom}px`,
      fontWeight: "normal",
      lineHeight: String(FONT.lineHeight),
      textAlign: "center",
      backgroundColor: "var(--cd-ui-flaeche-hoch)",
      border: "1px solid var(--cd-ui-interaktion)",
      outline: "",
    };

    return {
      bounds,
      style,
      options: { centerVertically: true },
      text: shape.vcLabel || "",
    };
  }

  update(element: Element, newText: string): void {
    this.vcModeling.updateLabel(element as VcShape, VcLabelEditingProvider.sanitizeLabel(newText));
  }

  /**
   * The library takes every key of its box (Enter saves, Escape cancels, each one stopped), also one
   * the browser still sends to a box the host made inert or hid: such a key goes to the page instead.
   */
  private static leaveKeysOnHiddenBoxToPage(directEditing: DirectEditingLike): void {
    const textbox = directEditing._textbox;
    if (!textbox) return;
    const handleKey = textbox.keyHandler;
    textbox.keyHandler = (event) => {
      if (!isKeyOnHiddenTarget(event)) handleKey(event);
    };
  }

  private static sanitizeLabel(text: string): string {
    return text.replace(/\r\n?/g, "\n").trim();
  }
}
