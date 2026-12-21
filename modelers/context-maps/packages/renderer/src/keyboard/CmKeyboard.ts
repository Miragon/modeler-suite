import type Canvas from "diagram-js/lib/core/Canvas";
import type CommandStack from "diagram-js/lib/command/CommandStack";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type Modeling from "diagram-js/lib/features/modeling/Modeling";
import type { Element } from "diagram-js/lib/model/Types";
import { isUnhandledKey, targetsCanvas } from "@miragon/modeler-diagram-js";
import { isCmElement } from "../model/index.js";
import type { CmReadOnly } from "../read-only/index.js";

export interface CmKeyboardConfig {
  /**
   * Bind Cmd/Ctrl+Z, Cmd/Ctrl+Shift+Z and Cmd/Ctrl+Y to the canvas command stack (default true).
   * A host that owns the history (the VS Code document) passes false, so the keys reach it.
   */
  undoRedoKeys?: boolean | undefined;
}

/**
 * Select all, undo, redo and delete, only while the canvas itself has the focus, as diagram-js 15's
 * own keyboard: keys on the page, the chrome or an editor pass, and so do handled and IME keys.
 */
export default class CmKeyboard {
  static $inject = [
    "config.cmKeyboard",
    "canvas",
    "commandStack",
    "selection",
    "modeling",
    "elementRegistry",
    "eventBus",
    "cmReadOnly",
  ];

  // oxlint-disable-next-line max-params -- didi injects the services by position
  constructor(
    config: CmKeyboardConfig | undefined,
    canvas: Canvas,
    commandStack: CommandStack,
    selection: Selection,
    modeling: Modeling,
    elementRegistry: ElementRegistry,
    eventBus: EventBus,
    readOnly: Pick<CmReadOnly, "isReadOnly">,
  ) {
    const doc = canvas.getContainer().ownerDocument ?? document;
    const undoRedoKeys = config?.undoRedoKeys ?? true;

    const onKeydown = (e: KeyboardEvent): void => {
      if (!isUnhandledKey(e) || !targetsCanvas(e, canvas)) return;
      const cmd = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      // Under the read-only lock too, else VS Code selects all of the chrome's text.
      if (cmd && key === "a" && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        selection.select(elementRegistry.filter((element) => isCmElement(element)) as Element[]);
        return;
      }
      if (readOnly.isReadOnly()) return;

      const historyStep = cmd ? CmKeyboard.#historyStep(key, e.shiftKey) : undefined;
      if (historyStep) {
        if (!undoRedoKeys) return;
        e.preventDefault();
        if (historyStep === "undo" && commandStack.canUndo()) commandStack.undo();
        if (historyStep === "redo" && commandStack.canRedo()) commandStack.redo();
      } else if (key === "delete" || key === "backspace") {
        const sel = selection.get() as Element[];
        if (sel.length) {
          e.preventDefault();
          modeling.removeElements([...sel]);
        }
      }
    };

    doc.addEventListener("keydown", onKeydown);
    eventBus.on("diagram.destroy", () => doc.removeEventListener("keydown", onKeydown));
  }

  static #historyStep(key: string, shiftKey: boolean): "undo" | "redo" | undefined {
    if (key === "z") return shiftKey ? "redo" : "undo";
    if (key === "y" && !shiftKey) return "redo";
    return undefined;
  }
}
