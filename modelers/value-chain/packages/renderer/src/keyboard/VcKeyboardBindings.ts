import KeyboardBindings from "diagram-js/lib/features/keyboard/KeyboardBindings";
import { hasModifier, isCmd, isKey } from "diagram-js/lib/features/keyboard/KeyboardUtil";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Keyboard from "diagram-js/lib/features/keyboard/Keyboard";
import type EditorActions from "diagram-js/lib/features/editor-actions/EditorActions";

interface KeyContext {
  keyEvent: KeyboardEvent;
}

export interface VcKeyboardConfig {
  /** Bind the undo and redo keys to the canvas (default true); false leaves them to the host. */
  undoRedoKeys?: boolean | undefined;
}

const UNDO_REDO_ACTIONS: ReadonlySet<string> = new Set(["undo", "redo"]);

/** diagram-js's bindings plus the tool keys L, H, S, C, E and Cmd/Ctrl+A, on the focused canvas. */
export default class VcKeyboardBindings extends KeyboardBindings {
  static override $inject = ["eventBus", "keyboard", "config.vcKeyboard"];

  private readonly undoRedoKeys: boolean;

  constructor(eventBus: EventBus, keyboard: Keyboard, config: VcKeyboardConfig | undefined) {
    super(eventBus, keyboard);
    this.undoRedoKeys = config?.undoRedoKeys ?? true;
  }

  override registerBindings(keyboard: Keyboard, editorActions: EditorActions): void {
    // Unbound, the keys stay unprevented and reach whoever owns the history.
    const boundActions = this.undoRedoKeys
      ? editorActions
      : (Object.create(editorActions, {
          isRegistered: {
            value: (action: string) =>
              !UNDO_REDO_ACTIONS.has(action) && editorActions.isRegistered(action),
          },
        }) as EditorActions);
    super.registerBindings(keyboard, boundActions);

    const addListener = (action: string, listener: (context: KeyContext) => boolean | void) => {
      if (editorActions.isRegistered(action)) {
        keyboard.addListener(listener as never);
      }
    };

    const bindTool = (action: string, keys: string[]): void => {
      addListener(action, (context) => {
        const event = context.keyEvent;
        if (isKey(keys, event) && !hasModifier(event)) {
          editorActions.trigger(action, {});
          return true;
        }
        return undefined as unknown as boolean;
      });
    };

    bindTool("lassoTool", ["l", "L"]);
    bindTool("handTool", ["h", "H"]);
    bindTool("spaceTool", ["s", "S"]);
    bindTool("globalConnectTool", ["c", "C"]);
    bindTool("directEditing", ["e", "E"]);

    // diagram-js binds no select all; an unhandled Cmd/Ctrl+A would select the page's text.
    addListener("selectAll", (context) => {
      const event = context.keyEvent;
      if (isCmd(event) && isKey(["a", "A"], event) && !event.shiftKey && !event.altKey) {
        editorActions.trigger("selectAll", {});
        return true;
      }
      return undefined as unknown as boolean;
    });
  }
}
