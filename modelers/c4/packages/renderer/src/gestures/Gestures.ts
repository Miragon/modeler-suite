import type Canvas from "diagram-js/lib/core/Canvas";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Dragging from "diagram-js/lib/features/dragging/Dragging";
import { toPoint } from "diagram-js/lib/util/Event";

const FIRST = 100_000;
const LAST = -100_000;

const PAN_PREFIX = "hand.move";

/** Before a command (`execute` for a redo, which skips `preExecute`) or an undo changes anything. */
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
 * The drags that hold no element, so they are no gesture (contract 1.5) and an import leaves them
 * running: an armed palette tool waiting for its press (lasso, hand, `global-connect`) and the
 * hand tool's pan. The connect drag a `global-connect` press starts is a gesture.
 */
const NO_GESTURE_PREFIXES: ReadonlySet<string> = new Set([
  "lasso.selection",
  "hand",
  PAN_PREFIX,
  "global-connect",
]);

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
 * A gesture runs from the drag's activation past the threshold until diagram-js cleans the drag
 * up, so it still runs in the drop's command and in the change listener a host imports from.
 *
 * A user's action is what the diagram does for one input (a drop, a drag's start, a keyboard
 * create, a label commit, a key's command, an undo or a redo). It runs until the task handling the
 * input is over, and longer while a step it scheduled holds it (`holdAction`): the input's work
 * goes on after the listeners a host imports from.
 */
export default class Gestures {
  static $inject = ["eventBus", "dragging", "canvas"];

  private gesture: DragContext | null = null;
  /** The drag whose drop is being applied, from its `drag.end` until it has ended. */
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
    // The first `drag.move` comes right after diagram-js activated the drag, once no start
    // listener refused it (a refused start never sets the drag active).
    eventBus.on("drag.move", FIRST, () => this.noticeStart());
    eventBus.on("drag.end", FIRST, () => this.noticeDrop());
    // `Dragging.move` clears the selection after this event and then reads the drag: an import
    // from a host's selection listener there would end the drag under it.
    eventBus.on("drag.start", FIRST, () => this.noticeAction());
    // Before any listener inside the command or its change listener imports.
    eventBus.on(COMMAND_STARTS, FIRST, () => this.noticeAction());
    // First, so a cleanup listener that throws cannot keep the gesture running.
    eventBus.on("drag.cleanup", FIRST, () => this.noticeEnd());
    eventBus.on(["drag.ended", "drag.canceled"], FIRST, () => {
      this.droppingDrag = null;
    });
    eventBus.on("canvas.viewbox.changed", () => {
      if (this.dragging.context() !== this.scrollingPan) this.anchorPanToView();
    });
    // The pan's own scroll must not re-anchor it: diagram-js rounds the distance to whole units,
    // which would add up. Told apart by its drag, since a flag left set by a listener that throws
    // would keep the next pan from re-anchoring.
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
   * Ends a running gesture as Escape does, for an import about to replace the elements it holds:
   * its release would apply a command to removed shapes. A press below the threshold ends too; the
   * selection is not restored. A drag that is no gesture runs on, and so does a drop being applied,
   * which a cancel would pull out from under diagram-js's own end.
   */
  cancel(): void {
    const context = this.dragging.context() as DragContext | null;
    if (!context || NO_GESTURE_PREFIXES.has(context.prefix) || this.dropping(context)) return;
    this.dragging.cancel(false);
  }

  /**
   * While a user's action is being applied, a promise that resolves once it has ended (its task is
   * over and no step it scheduled holds it); otherwise `undefined`. An import waits for it, so
   * nothing the action still does finds its elements replaced.
   */
  actionEnded(): Promise<void> | undefined {
    if (!this.actionRunning()) return undefined;
    return new Promise((resolve) => this.actionWaiters.push(resolve));
  }

  /** Whether a user's action is being applied, without waiting for its end. */
  isActionRunning(): boolean {
    return this.actionRunning();
  }

  /**
   * Keeps the user's action running for a step it scheduled for later (a popup or a label editor
   * after an append); returns the release. The step releases it in a `finally` once it has run,
   * never while the popup stays open: a hold never released keeps every later import waiting.
   */
  holdAction(): () => void {
    const hold = {};
    this.actionHolds.add(hold);
    return () => {
      if (this.actionHolds.delete(hold)) this.settleAction();
    };
  }

  /**
   * Runs `teardown` (the modeler's destroy) at once, or, while the handler of the user's input goes
   * on with the diagram, once that handler has returned: a host may destroy the modeler from any
   * listener, and diagram-js's handlers read the canvas after them.
   */
  tearDownAfterHandler(teardown: () => void): void {
    if (this.handlerGoesOn) queueMicrotask(teardown);
    else teardown();
  }

  /**
   * Told apart by its drag, not by a flag: a drop whose cleanup throws keeps diagram-js from
   * announcing its end, and a flag left set would keep every later import from ending a gesture.
   */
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
   * returned, which no listener that throws can keep from running.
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

  /**
   * A listener that throws is reported, never left to break the drag it runs inside. One that an
   * earlier listener unsubscribed during the same delivery is skipped.
   */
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
   * After a view change the pan did not make, its next move would put the old view back (L5): it
   * starts again from the diagram point now under the pointer.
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
