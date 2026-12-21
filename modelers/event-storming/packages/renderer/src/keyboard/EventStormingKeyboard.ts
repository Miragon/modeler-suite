import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type CommandStack from "diagram-js/lib/command/CommandStack";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Create from "diagram-js/lib/features/create/Create";
import type LassoTool from "diagram-js/lib/features/lasso-tool/LassoTool";
import type Mouse from "diagram-js/lib/features/mouse/Mouse";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type Modeling from "diagram-js/lib/features/modeling/Modeling";
import type { Element } from "diagram-js/lib/model/Types";
import type { Injector } from "didi";
import type { EventStormingCopyPaste } from "../modeling/index.js";
import type { EventStormingElementFactory } from "../elements/index.js";
import type { EventStormingReadOnly } from "../read-only/index.js";
import { STICKY_STYLES } from "../draw/index.js";
import { isEventStormingConnection, isEventStormingShape } from "../model/index.js";
import { isUnhandledKey, targetsCanvas } from "@miragon/modeler-diagram-js";

/** Arrow-key nudge in diagram px (Shift = coarse). */
const NUDGE_STEP = 2;
const NUDGE_STEP_COARSE = 10;

const ARROW_DELTAS: Record<string, { x: number; y: number }> = {
  arrowleft: { x: -1, y: 0 },
  arrowright: { x: 1, y: 0 },
  arrowup: { x: 0, y: -1 },
  arrowdown: { x: 0, y: 1 },
};

interface BoardKey {
  readsTheBoard: boolean;
  /**
   * The lasso and the creates at the pointer (E, C, paste), which would take a press meant
   * elsewhere.
   */
  startsAGesture: boolean;
  /** The nudge and the duplicate, which during a drawing's point drag would act on that drawing. */
  nudgesOrDuplicates: boolean;
  handle(): void;
}

/** What the keyboard reads of `EventStormingDrawTool`, which imports the key scope from here. */
interface DrawToolLine {
  holdsLine(): boolean;
}

/** What the keyboard reads of `EventStormingDrawingHandles`, which imports the key scope too. */
interface DrawingPointDrag {
  isDraggingPoint(): boolean;
}

export interface EventStormingKeyboardConfig {
  /**
   * Bind Cmd/Ctrl+Z, Cmd/Ctrl+Shift+Z and Cmd/Ctrl+Y to the canvas command stack (default true).
   * A host that owns the history (the VS Code document) passes false so the keys reach it.
   */
  undoRedoKeys?: boolean | undefined;
}

/**
 * The board's keys: undo/redo, select all, delete, copy, paste, duplicate, nudge, and E, C and L
 * for an event, a command and the lasso. A DOM listener that acts only while the canvas has the
 * focus, as diagram-js 15's keyboard does. Under the read-only lock only select all, copy and the
 * lasso stay. A line the draw tool holds and a drawing's point drag take the keys that would start
 * a gesture or act on the drawing, without acting.
 */
export default class EventStormingKeyboard {
  static $inject = [
    "config.eventStormingKeyboard",
    "canvas",
    "commandStack",
    "selection",
    "modeling",
    "eventStormingCopyPaste",
    "eventStormingElementFactory",
    "create",
    "mouse",
    "lassoTool",
    "eventBus",
    "elementRegistry",
    "eventStormingReadOnly",
    "injector",
  ];

  private readonly undoRedoKeys: boolean;

  // oxlint-disable-next-line max-params -- didi injects the services by position
  constructor(
    config: EventStormingKeyboardConfig | undefined,
    private readonly canvas: Canvas,
    private readonly commandStack: CommandStack,
    private readonly selection: Selection,
    private readonly modeling: Modeling,
    private readonly copyPaste: EventStormingCopyPaste,
    private readonly factory: EventStormingElementFactory,
    private readonly create: Create,
    private readonly mouse: Mouse,
    private readonly lassoTool: LassoTool,
    eventBus: EventBus,
    private readonly elementRegistry?: ElementRegistry,
    private readonly readOnly?: Pick<EventStormingReadOnly, "isReadOnly">,
    private readonly injector?: Pick<Injector, "get">,
  ) {
    this.undoRedoKeys = config?.undoRedoKeys ?? true;
    // On the document, after every listener closer to the target, so a key one of them handled
    // stays theirs; the keys of the label editor, the palette and the context pad are not the
    // board's.
    const onKeydown = (e: KeyboardEvent) => this.onKeydown(e);
    document.addEventListener("keydown", onKeydown);
    eventBus.on("diagram.destroy", () => document.removeEventListener("keydown", onKeydown));
  }

  private onKeydown(e: KeyboardEvent): void {
    if (!isUnhandledKey(e) || !targetsCanvas(e, this.canvas)) return;
    const boardKey = this.boardKeyOf(e);
    if (!boardKey) return;
    // A line in progress owns the presses on the canvas (#243); the key is taken without acting, so
    // a host sees it as while no line is drawn.
    if (boardKey.startsAGesture && this.drawTool()?.holdsLine()) {
      e.preventDefault();
      return;
    }
    // A point drag owns its drawing and the release (#375); its keys are taken the same way.
    if (
      (boardKey.startsAGesture || boardKey.nudgesOrDuplicates) &&
      this.drawingHandles()?.isDraggingPoint()
    ) {
      e.preventDefault();
      return;
    }
    if (!boardKey.readsTheBoard && this.readOnly?.isReadOnly()) return;
    boardKey.handle();
  }

  // Looked up, not injected: the keyboard module also runs on a diagram without the draw tool.
  private drawTool(): DrawToolLine | null | undefined {
    return this.injector?.get<DrawToolLine | null>("eventStormingDrawTool", false);
  }

  private drawingHandles(): DrawingPointDrag | null | undefined {
    return this.injector?.get<DrawingPointDrag | null>("eventStormingDrawingHandles", false);
  }

  /** The board's own key for `e`, `undefined` for one it leaves alone. */
  private boardKeyOf(e: KeyboardEvent): BoardKey | undefined {
    const cmd = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    return this.readingKeyOf(e, cmd, key) ?? this.editingKeyOf(e, cmd, key);
  }

  private readingKeyOf(e: KeyboardEvent, cmd: boolean, key: string): BoardKey | undefined {
    if (cmd && key === "a" && !e.shiftKey && !e.altKey) {
      return EventStormingKeyboard.reading(() => {
        e.preventDefault();
        const all = (this.elementRegistry?.getAll() ?? []).filter(
          (element) => isEventStormingShape(element) || isEventStormingConnection(element),
        );
        this.selection.select(all as Element[]);
      });
    }
    if (cmd && key === "c") {
      return EventStormingKeyboard.reading(() => {
        if (this.copyPaste.copy()) e.preventDefault();
      });
    }
    if (!cmd && !e.altKey && key === "l") {
      return EventStormingKeyboard.startingAGesture(
        EventStormingKeyboard.reading(() => {
          e.preventDefault();
          const lastMove = this.mouse.getLastMoveEvent();
          this.lassoTool.activateSelection((lastMove ?? e) as MouseEvent, !!lastMove);
        }),
      );
    }
    return undefined;
  }

  private editingKeyOf(e: KeyboardEvent, cmd: boolean, key: string): BoardKey | undefined {
    const isUndo = cmd && key === "z" && !e.shiftKey;
    const isRedo = (cmd && key === "z" && e.shiftKey) || (cmd && key === "y");
    if (isUndo || isRedo) {
      if (!this.undoRedoKeys) return undefined;
      return EventStormingKeyboard.editing(() => {
        e.preventDefault();
        if (isUndo) this.commandStack.undo();
        else this.commandStack.redo();
      });
    }
    if (cmd && key === "v") {
      return EventStormingKeyboard.startingAGesture(
        EventStormingKeyboard.editing(() => {
          if (this.copyPaste.paste()) e.preventDefault();
        }),
      );
    }
    if (cmd && key === "d") {
      return EventStormingKeyboard.nudgingOrDuplicating(
        EventStormingKeyboard.editing(() => {
          e.preventDefault();
          this.copyPaste.duplicate();
        }),
      );
    }
    if (key === "delete" || key === "backspace") {
      return EventStormingKeyboard.editing(() => {
        const sel = this.selection.get() as Element[];
        if (sel.length) {
          e.preventDefault();
          this.modeling.removeElements(sel);
        }
      });
    }
    if (!cmd && !e.altKey && (key === "e" || key === "c")) {
      return EventStormingKeyboard.startingAGesture(
        EventStormingKeyboard.editing(() =>
          this.createAtPointer(e, key === "e" ? "event" : "command"),
        ),
      );
    }
    if (key in ARROW_DELTAS && !cmd) {
      return EventStormingKeyboard.nudgingOrDuplicating(
        EventStormingKeyboard.editing(() => this.nudge(e, ARROW_DELTAS[key]!)),
      );
    }
    return undefined;
  }

  /** Quick create: the new sticky attaches to the cursor, as a create from the palette does. */
  private createAtPointer(e: KeyboardEvent, kind: "event" | "command"): void {
    const lastMove = this.mouse.getLastMoveEvent();
    if (!lastMove) return;
    e.preventDefault();
    const shape = this.factory.createNew(kind, STICKY_STYLES[kind].label);
    this.create.start(lastMove, shape as unknown as Element);
  }

  private nudge(e: KeyboardEvent, direction: { x: number; y: number }): void {
    const sel = this.selection.get() as Element[];
    if (!sel.length) return;
    e.preventDefault();
    const step = e.shiftKey ? NUDGE_STEP_COARSE : NUDGE_STEP;
    this.modeling.moveElements(sel, { x: direction.x * step, y: direction.y * step });
  }

  private static reading(handle: () => void): BoardKey {
    return {
      readsTheBoard: true,
      startsAGesture: false,
      nudgesOrDuplicates: false,
      handle,
    };
  }

  private static editing(handle: () => void): BoardKey {
    return {
      readsTheBoard: false,
      startsAGesture: false,
      nudgesOrDuplicates: false,
      handle,
    };
  }

  private static startingAGesture(boardKey: BoardKey): BoardKey {
    return { ...boardKey, startsAGesture: true };
  }

  private static nudgingOrDuplicating(boardKey: BoardKey): BoardKey {
    return {
      ...boardKey,
      nudgesOrDuplicates: true,
    };
  }
}
