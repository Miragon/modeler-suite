/**
 * The canvas's keys. They act only while the key press targets the canvas `<svg>`, never while a
 * modal dialog is open or the canvas is inert or hidden; a handled key or one of an IME composition is
 * left alone. Zoom and fit keys are the host chrome's (guide §5.8).
 */

import type Canvas from "diagram-js/lib/core/Canvas";
import type EventBus from "diagram-js/lib/core/EventBus";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type CommandStack from "diagram-js/lib/command/CommandStack";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type Modeling from "diagram-js/lib/features/modeling/Modeling";
import type CopyPaste from "diagram-js/lib/features/copy-paste/CopyPaste";
import type Dragging from "diagram-js/lib/features/dragging/Dragging";
import type Rules from "diagram-js/lib/features/rules/Rules";
import type { Injector } from "didi";
import type { Element, Shape } from "diagram-js/lib/model/Types";
import { isUnhandledKey, targetsCanvas } from "@miragon/modeler-diagram-js";
import type { TtReadOnly } from "../read-only/index.js";

const NUDGE_STEP = 1;
const NUDGE_STEP_FAST = 10;

const ARROW_DIRECTIONS: Record<string, { x: number; y: number }> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

const MODAL_SELECTOR = '[aria-modal="true"], dialog[open]';

export interface TtKeyboardConfig {
  /**
   * Bind Cmd/Ctrl+Z, Cmd/Ctrl+Shift+Z and Cmd/Ctrl+Y to the canvas command stack (default true).
   * A host that owns the history (the VS Code document) passes false so the keys reach it.
   */
  undoRedoKeys?: boolean | undefined;
}

export default class TtKeyboard {
  static $inject = [
    "config.ttKeyboard",
    "eventBus",
    "canvas",
    "elementRegistry",
    "commandStack",
    "selection",
    "modeling",
    "copyPaste",
    "rules",
    "injector",
  ];

  readonly #undoRedoKeys: boolean;
  readonly #dragging: Dragging | undefined;
  readonly #readOnly: TtReadOnly | undefined;

  // oxlint-disable-next-line max-params -- didi injects the services by position
  constructor(
    config: TtKeyboardConfig | undefined,
    eventBus: EventBus,
    private readonly canvas: Canvas,
    private readonly elementRegistry: ElementRegistry,
    private readonly commandStack: CommandStack,
    private readonly selection: Selection,
    private readonly modeling: Modeling,
    private readonly copyPaste: CopyPaste,
    private readonly rules: Rules,
    injector: Injector,
  ) {
    const doc = canvas.getContainer().ownerDocument ?? document;
    this.#undoRedoKeys = config?.undoRedoKeys ?? true;
    this.#dragging = injector.get<Dragging>("dragging", false);
    this.#readOnly = injector.get<TtReadOnly>("ttReadOnly", false);
    const onKeyDown = (e: KeyboardEvent) => this.#onKeyDown(e, doc);
    doc.addEventListener("keydown", onKeyDown);
    eventBus.on("diagram.destroy", () => doc.removeEventListener("keydown", onKeyDown));
  }

  #onKeyDown(e: KeyboardEvent, doc: Document): void {
    if (!isUnhandledKey(e) || e.altKey) return;
    // A host marks the canvas inert or hides it while something else fronts it, e.g. a start screen.
    if (!targetsCanvas(e, this.canvas) || doc.querySelector(MODAL_SELECTOR)) return;
    const cmd = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    if (this.#handleReadingKey(e, cmd, key)) return;
    if (this.#readOnly?.isReadOnly()) return;
    this.#handleEditingKey(e, cmd, key);
  }

  /** Keys that only read the diagram; they stay under the read-only lock. */
  #handleReadingKey(e: KeyboardEvent, cmd: boolean, key: string): boolean {
    if (cmd && key === "a" && !e.shiftKey) {
      e.preventDefault();
      this.selection.select(this.elementRegistry.filter((element) => Boolean(element.parent)));
    } else if (cmd && key === "c" && !e.shiftKey) {
      const sel = this.selection.get() as Element[];
      if (!sel.length) return true;
      e.preventDefault();
      this.copyPaste.copy(sel);
    } else if (!cmd && key === "escape") {
      if (this.#dragging?.context() || !this.selection.get().length) return true;
      e.preventDefault();
      this.selection.select(null);
    } else {
      return false;
    }
    return true;
  }

  #handleEditingKey(e: KeyboardEvent, cmd: boolean, key: string): void {
    const undo = cmd && key === "z" && !e.shiftKey;
    const redo = (cmd && key === "z" && e.shiftKey) || (cmd && key === "y" && !e.shiftKey);
    if (undo || redo) {
      this.#handleHistoryKey(e, undo);
    } else if (key === "delete" || key === "backspace") {
      const sel = this.selection.get() as Element[];
      if (sel.length) {
        e.preventDefault();
        this.modeling.removeElements([...sel]);
      }
    } else if (cmd && key === "v" && !e.shiftKey) {
      e.preventDefault();
      this.copyPaste.paste();
    } else if (!cmd && Object.hasOwn(ARROW_DIRECTIONS, e.key)) {
      this.#nudge(e);
    }
  }

  #handleHistoryKey(e: KeyboardEvent, undo: boolean): void {
    if (!this.#undoRedoKeys) return;
    e.preventDefault();
    if (undo && this.commandStack.canUndo()) this.commandStack.undo();
    if (!undo && this.commandStack.canRedo()) this.commandStack.redo();
  }

  #nudge(e: KeyboardEvent): void {
    const shapes = (this.selection.get() as Element[]).filter(TtKeyboard.#isShape);
    if (!shapes.length || !this.rules.allowed("elements.move", { shapes })) return;
    e.preventDefault();
    const direction = ARROW_DIRECTIONS[e.key]!;
    const step = e.shiftKey ? NUDGE_STEP_FAST : NUDGE_STEP;
    this.modeling.moveElements(shapes, { x: direction.x * step, y: direction.y * step });
  }

  static #isShape(element: Element): element is Shape {
    return !("waypoints" in element);
  }
}
