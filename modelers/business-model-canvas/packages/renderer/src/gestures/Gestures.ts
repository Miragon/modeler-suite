import type Canvas from "diagram-js/lib/core/Canvas";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Dragging from "diagram-js/lib/features/dragging/Dragging";
import { toPoint } from "diagram-js/lib/util/Event";

const FIRST = 100_000;
const LAST = -100_000;

const PAN_PREFIX = "hand.move";

/**
 * Before a command (`execute` for a redo, which skips `preExecute`) or an undo changes anything,
 * nested ones included, so a listener inside the command already finds the action.
 */
const COMMAND_STARTS = ["commandStack.preExecute", "commandStack.execute", "commandStack.revert"];

/** The steps after which the handler of the user's input goes on with the diagram. */
const HANDLER_GOES_ON_EVENTS = [
  "drag.init",
  "drag.start",
  "drag.end",
  "drag.cancel",
  "drag.cleanup",
  ...COMMAND_STARTS,
];

/**
 * Drags that hold no element, so no gesture (contract 1.5): an armed lasso or hand tool and the
 * pan. An import leaves them running. A modeler with diagram-js's space or global connect tool
 * adds `spaceTool.selection` and `global-connect` here.
 */
const NO_GESTURE_PREFIXES: ReadonlySet<string> = new Set(["lasso.selection", "hand", PAN_PREFIX]);

interface Point {
  x: number;
  y: number;
}

interface DragContext {
  prefix: string;
  active?: boolean;
  globalStart: Point;
  localStart: Point;
  payload: { originalEvent?: Event | null };
}

export type GestureListener = (active: boolean) => void;

/**
 * The user's gestures on the canvas: whether one runs (the contract's `interaction`), ending one
 * before an import replaces the elements it holds, and the user's action an import waits for.
 *
 * A gesture runs from the drag's activation until diagram-js cleans it up, so it still runs in the
 * drop's own command and in the change listener a host imports from.
 *
 * A user's action (a drop, a drag's start, a keyboard create, a label commit, a command, an undo)
 * runs until the task that handles the input is over, and longer while a step it scheduled holds
 * it (`holdAction`): the input's work goes on after the listeners a host imports from.
 */
export default class Gestures {
  static $inject = ["eventBus", "dragging", "canvas"];

  private gesture: DragContext | null = null;
  /** From its `drag.end` until it has ended. */
  private droppingDrag: DragContext | null = null;
  private actionInTask = false;
  /** From one of `HANDLER_GOES_ON_EVENTS` until the handler of the user's input has returned. */
  private handlerGoesOn = false;
  /** The pan whose own scroll runs, while the hand tool scrolls for its `hand.move.move`. */
  private scrollingPan: DragContext | null = null;
  private readonly actionHolds = new Set<object>();
  private actionWaiters: Array<() => void> = [];
  private readonly listeners = new Set<GestureListener>();

  constructor(
    eventBus: EventBus,
    private readonly dragging: Dragging,
    private readonly canvas: Canvas,
  ) {
    // Ahead of the cleanup's listener below, which tells the host that the gesture ended.
    eventBus.on(HANDLER_GOES_ON_EVENTS, FIRST, () => this.noticeHandlerGoesOn());
    // Right after diagram-js activated the drag; a refused start never sets it active.
    eventBus.on("drag.move", FIRST, () => this.noticeStart());
    eventBus.on("drag.end", FIRST, () => this.noticeDrop());
    // `Dragging.move` clears the selection after this event and then reads the drag: an import
    // from a selection listener there would end the drag under it.
    eventBus.on("drag.start", FIRST, () => this.noticeAction());
    eventBus.on(COMMAND_STARTS, FIRST, () => this.noticeAction());
    // First, so a cleanup listener that throws cannot keep the gesture running.
    eventBus.on("drag.cleanup", FIRST, () => this.noticeEnd());
    eventBus.on(["drag.ended", "drag.canceled"], FIRST, () => {
      this.droppingDrag = null;
    });
    // The import's fit, a host's `setViewState` and the shell's fit each move the view under a pan.
    eventBus.on("canvas.viewbox.changed", () => {
      if (this.dragging.context() !== this.scrollingPan) this.anchorPanToView();
    });
    // The pan's own scroll must not re-anchor it, or diagram-js's rounding would add up; told apart
    // by its drag, not a flag, which a throwing listener could leave set.
    eventBus.on(`${PAN_PREFIX}.move`, FIRST, () => {
      this.scrollingPan = this.dragging.context() as DragContext | null;
    });
    eventBus.on(`${PAN_PREFIX}.move`, LAST, () => {
      this.scrollingPan = null;
    });
    // Before diagram-js cancels a running drag: a step that never runs holds no import.
    eventBus.on("diagram.destroy", FIRST, () => {
      this.listeners.clear();
      this.actionHolds.clear();
      this.settleAction();
    });
  }

  /** Whether a gesture runs: from its start until its drop or cancel. */
  isActive(): boolean {
    return this.gesture !== null;
  }

  /** Called with the new value each time `isActive()` changes; returns the unsubscribe. */
  onChange(listener: GestureListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Ends a running gesture as Escape does, before an import replaces its elements: diagram-js keeps
   * a drag across a cleared canvas, and its release would throw half-way. A drag that is no gesture
   * runs on, and so does a drop being applied, whose command has run.
   */
  cancel(): void {
    const context = this.dragging.context() as DragContext | null;
    if (!context || NO_GESTURE_PREFIXES.has(context.prefix) || this.dropping(context)) return;
    this.dragging.cancel(false);
  }

  /**
   * While a user's action is applied, a promise that resolves once it has ended; otherwise
   * `undefined`. An import waits for it, so nothing the action still does finds its elements
   * replaced (diagram-js's `SelectionBehavior` throws on a removed shape).
   */
  actionEnded(): Promise<void> | undefined {
    if (!this.actionRunning()) return undefined;
    return new Promise((resolve) => this.actionWaiters.push(resolve));
  }

  /**
   * Keeps the user's action running for a step it scheduled for later; returns the release. The
   * step releases it in a `finally` once it has run, never while its popup stays open: a hold never
   * released keeps every later import waiting.
   */
  holdAction(): () => void {
    const hold = {};
    this.actionHolds.add(hold);
    return () => {
      if (this.actionHolds.delete(hold)) this.settleAction();
    };
  }

  /**
   * Runs `teardown` at once, or once the handler of the user's input has returned while it goes on
   * with the diagram: a host may destroy the modeler from any listener, and diagram-js's drag and
   * command handlers read the canvas after their listeners have run.
   */
  tearDownAfterHandler(teardown: () => void): void {
    if (this.handlerGoesOn) queueMicrotask(teardown);
    else teardown();
  }

  /** By its drag, not a flag: a drop whose cleanup throws never announces its end. */
  private dropping(context: DragContext): boolean {
    return this.droppingDrag === context && this.dragging.context() === context;
  }

  private actionRunning(): boolean {
    return this.actionInTask || this.actionHolds.size > 0;
  }

  private noticeStart(): void {
    const context = this.dragging.context() as DragContext | null;
    if (this.gesture || !context?.active || NO_GESTURE_PREFIXES.has(context.prefix)) return;
    this.gesture = context;
    this.notify(true);
  }

  private noticeDrop(): void {
    this.droppingDrag = this.dragging.context() as DragContext | null;
    this.noticeAction();
  }

  /**
   * The rest of the task belongs to the action: a microtask runs once the input's handler has
   * returned, and no throwing listener of a later event can keep it from ending.
   */
  private noticeAction(): void {
    if (this.actionInTask) return;
    this.actionInTask = true;
    queueMicrotask(() => {
      this.actionInTask = false;
      this.settleAction();
    });
  }

  private noticeHandlerGoesOn(): void {
    if (this.handlerGoesOn) return;
    this.handlerGoesOn = true;
    queueMicrotask(() => {
      this.handlerGoesOn = false;
    });
  }

  private settleAction(): void {
    if (this.actionRunning()) return;
    for (const resolve of this.actionWaiters.splice(0)) resolve();
  }

  private noticeEnd(): void {
    if (!this.gesture) return;
    this.gesture = null;
    this.notify(false);
  }

  /** A throwing listener is reported, never left to break the drag it runs inside. */
  private notify(active: boolean): void {
    for (const listener of [...this.listeners]) {
      if (!this.listeners.has(listener)) continue;
      try {
        listener(active);
      } catch (error) {
        reportError(error);
      }
    }
  }

  /**
   * After a view change the pan did not make, its next move would put the old view back, undoing an
   * import's fit or a restored view (L5): it starts again from the point now under the pointer.
   */
  private anchorPanToView(): void {
    const pan = this.dragging.context() as DragContext | null;
    if (pan?.prefix !== PAN_PREFIX) return;
    const lastMove = pan.active ? pan.payload.originalEvent : undefined;
    const pointer: Point = (lastMove && toPoint(lastMove)) || pan.globalStart;
    const viewbox = this.canvas.viewbox();
    const container = this.canvas.getContainer().getBoundingClientRect();
    pan.localStart = {
      x: viewbox.x + (pointer.x - container.left) / viewbox.scale,
      y: viewbox.y + (pointer.y - container.top) / viewbox.scale,
    };
  }
}
