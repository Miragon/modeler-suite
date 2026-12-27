import type EventBus from "diagram-js/lib/core/EventBus";
import type Dragging from "diagram-js/lib/features/dragging/Dragging";

/** A palette tool waiting for its next press holds no element, so an import leaves it armed. */
const ARMED_TOOL_PREFIXES: ReadonlySet<string> = new Set(["lasso.selection"]);

/** Ahead of every listener of the drop: one of them runs the command a host may import from. */
const BEFORE_THE_DROP = 10_000;

/** Ahead of every other listener, so that they see the new state. */
const FIRST = 10_000;

const LAST = -10_000;

/** Fired before a command, a redo or an undo changes the map; an import's history reset fires neither. */
const COMMAND_STARTS = ["commandStack.execute", "commandStack.revert"];

const HANDLER_GOES_ON_EVENTS = [
  "drag.init",
  "drag.start",
  "drag.end",
  "drag.cancel",
  "drag.cleanup",
  ...COMMAND_STARTS,
];

interface Gesture {
  prefix: string;
  active?: boolean;
}

interface Ending {
  gesture: Gesture;
  release(): void;
}

export type ActiveListener = (active: boolean) => void;

/**
 * The user's gestures on the canvas, and the user actions an import waits for.
 *
 * A gesture is a move, connect or lasso drag past the threshold, or a palette or context-pad create
 * while its preview follows the pointer. An armed tool and a pan are none. A user action is what a
 * host hears in a listener (a command, an undo, a redo, a drop, a drag's activation) together with
 * the steps it deferred; an import that waits for `whenActionEnded()` replaces no element the
 * action still works on, and then ends every running gesture.
 */
export default class CmGestureCancel {
  static $inject = ["eventBus", "dragging"];

  private ending: Ending | null = null;
  private cancellingForClear = false;
  private active = false;
  private readonly activeListeners = new Set<ActiveListener>();
  private readonly runningActions = new Set<object>();
  private actionWaiters: Array<() => void> = [];
  private endActivation: () => void = () => undefined;
  private handlerGoesOn = false;

  constructor(
    eventBus: EventBus,
    private readonly dragging: Dragging,
  ) {
    // Registered first: ahead of the cleanup's listener below, which tells the host the gesture ended.
    eventBus.on(HANDLER_GOES_ON_EVENTS, FIRST, () => this.noteHandlerGoesOn());
    eventBus.on("drag.move", FIRST, () => {
      const gesture = this.runningGesture();
      if (gesture?.active && !CmGestureCancel.#isArmedTool(gesture)) this.setActive(true);
    });
    eventBus.on("drag.end", BEFORE_THE_DROP, () => this.startEnding());
    eventBus.on("drag.cleanup", FIRST, () => {
      this.startEnding();
      const ending = this.ending;
      if (ending) queueMicrotask(() => this.finishEnding(ending));
      this.setActive(false);
    });
    // The handler that ran a command goes on after it (selects, opens the name editor, starts a drag).
    eventBus.on(COMMAND_STARTS, FIRST, () => queueMicrotask(this.holdAction()));
    // `Dragging.move` fires the start, deselects (a host may import there) and the first move in one
    // call: an import inside it would end the drag under it, so the activation holds until the last
    // `drag.move` listener of that move has run.
    eventBus.on("drag.start", FIRST, () => {
      this.endActivation = this.holdAction();
      queueMicrotask(this.endActivation);
    });
    eventBus.on("drag.move", LAST, () => this.endActivation());
    // The scheduler drops its tasks on destroy: an import waiting for one rejects instead.
    eventBus.on("diagram.destroy", () => {
      this.ending = null;
      this.runningActions.clear();
      this.settleActions();
    });
  }

  /** True from a gesture's start until its drop or cancel. */
  isActive(): boolean {
    return this.active;
  }

  /** Called with the new value each time `isActive()` changes; returns the unsubscribe. */
  onActiveChange(listener: ActiveListener): () => void {
    this.activeListeners.add(listener);
    return () => this.activeListeners.delete(listener);
  }

  /** Settles once the running user action has finished; `undefined` while none runs. */
  whenActionEnded(): Promise<void> | undefined {
    if (this.runningActions.size === 0) return undefined;
    return new Promise((resolve) => this.actionWaiters.push(resolve));
  }

  /** Keeps the running user action going for a deferred step; returns its release. */
  holdAction(): () => void {
    const action = {};
    this.runningActions.add(action);
    return () => {
      if (this.runningActions.delete(action)) this.settleActions();
    };
  }

  /**
   * Runs `teardown` at once, or once the handler of the user's input has returned: a destroy from a
   * listener inside it would make diagram-js cancel the drag from its own cleanup (`reading
   * 'trapClick'`) and the canvas drop its root (`reading 'length'`) while the handler still reads
   * them.
   */
  tearDownAfterHandler(teardown: () => void): void {
    if (this.handlerGoesOn) queueMicrotask(teardown);
    else teardown();
  }

  /**
   * Cancels the running gesture and a press below the threshold, as Escape does, before an import or
   * `clear()` empties the canvas, without restoring the selection, which holds the elements that go.
   * An armed tool stays armed. An ending gesture is left alone: its drop has applied, and diagram-js
   * throws on a cancel from inside its own end or cleanup.
   */
  cancelForClear(): void {
    const gesture = this.runningGesture();
    if (!gesture || gesture === this.ending?.gesture || CmGestureCancel.#isArmedTool(gesture))
      return;
    this.cancellingForClear = true;
    try {
      this.dragging.cancel(false);
    } finally {
      this.cancellingForClear = false;
    }
  }

  /** True while a clear cancels a gesture: its cleanup must not select what the clear removes. */
  isCancellingForClear(): boolean {
    return this.cancellingForClear;
  }

  private noteHandlerGoesOn(): void {
    if (this.handlerGoesOn) return;
    this.handlerGoesOn = true;
    queueMicrotask(() => {
      this.handlerGoesOn = false;
    });
  }

  private startEnding(): void {
    const gesture = this.runningGesture();
    if (
      !gesture?.active ||
      CmGestureCancel.#isArmedTool(gesture) ||
      this.ending?.gesture === gesture
    )
      return;
    this.ending = { gesture, release: this.holdAction() };
  }

  private finishEnding(ending: Ending): void {
    if (this.ending === ending) this.ending = null;
    ending.release();
  }

  private settleActions(): void {
    if (this.runningActions.size > 0) return;
    for (const resolve of this.actionWaiters.splice(0)) resolve();
  }

  private setActive(active: boolean): void {
    if (this.active === active) return;
    this.active = active;
    for (const listener of [...this.activeListeners]) {
      if (this.activeListeners.has(listener)) CmGestureCancel.#deliver(listener, active);
    }
  }

  private runningGesture(): Gesture | null {
    return (this.dragging.context() as Gesture | null | undefined) ?? null;
  }

  static #isArmedTool(gesture: Gesture): boolean {
    return ARMED_TOOL_PREFIXES.has(gesture.prefix);
  }

  /** An error thrown inside a drag or a cancel would abort it half-way and leave imports waiting. */
  static #deliver(listener: ActiveListener, active: boolean): void {
    try {
      listener(active);
    } catch (error) {
      queueMicrotask(() => {
        throw error;
      });
    }
  }
}
