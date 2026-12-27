import type EventBus from "diagram-js/lib/core/EventBus";

/** Ahead of every other listener, so that every listener of the action finds it marked. */
const FIRST = 100_000;

/** Ahead of the interaction's report at `FIRST`, which may call a host that destroys the modeler. */
const BEFORE_THE_REPORT = FIRST + 1;

/**
 * A selection listener can run inside a command (`execute`, also of a redo or a nested command;
 * `revert` of an undo) before `changed`, and inside the `Dragging.move` that fires `drag.start`.
 */
const CALL_EVENTS = [
  "commandStack.execute",
  "commandStack.revert",
  "commandStack.changed",
  "drag.start",
];

/** The steps after which the handler of the user's input goes on with the diagram. */
const HANDLER_GOES_ON_EVENTS = [
  "drag.init",
  "drag.start",
  "drag.end",
  "drag.cancel",
  "drag.cleanup",
  "commandStack.execute",
  "commandStack.revert",
];

interface RunningAction {
  readonly ended: Promise<void>;
  end(): void;
}

/**
 * The user's actions that go on with the diagram after they changed it. An import a host makes
 * while one runs waits for it, since the rest of the action still holds the elements the import
 * would replace: a drop until `drag.cleanup` (#248); a command until the code that ran it has
 * selected the new element or opened its label editor (#285, #305); a drag's start until
 * `Dragging.move` has read the drag again after it deselects (#336). A command or a drag's start is
 * over in the microtask after its event: no action leaves work on the diagram to a later task.
 */
export class UserActions {
  #drop: RunningAction | undefined;
  /** A command or a drag's start, until the code that made it has returned. */
  #call: RunningAction | undefined;
  /** From one of `HANDLER_GOES_ON_EVENTS` until the handler of the user's input has returned. */
  #handlerGoesOn = false;

  constructor(eventBus: EventBus) {
    eventBus.on("drag.end", FIRST, () => {
      this.#drop ??= UserActions.#startAction();
    });
    eventBus.on(["drag.cleanup", "drag.ended", "drag.canceled"], FIRST, () => this.#endDrop());
    eventBus.on(CALL_EVENTS, FIRST, () => {
      if (this.#call) return;
      const started = UserActions.#startAction();
      this.#call = started;
      queueMicrotask(() => this.#endCall(started));
    });
    eventBus.on(HANDLER_GOES_ON_EVENTS, BEFORE_THE_REPORT, () => {
      if (this.#handlerGoesOn) return;
      this.#handlerGoesOn = true;
      queueMicrotask(() => {
        this.#handlerGoesOn = false;
      });
    });
  }

  running(): boolean {
    return this.#drop !== undefined || this.#call !== undefined;
  }

  /** Settles once no user action runs: at once at rest, after the running ones otherwise. */
  async untilNoActionRuns(): Promise<void> {
    for (let action = this.#drop ?? this.#call; action; action = this.#drop ?? this.#call) {
      await action.ended;
    }
  }

  /** Lets every waiter go (destroy), so none waits for an action that never ends. */
  stop(): void {
    this.#endDrop();
    this.#endCall(this.#call);
  }

  /**
   * Runs `teardown` at once, or after the handler of the user's input has returned: a host may
   * destroy the modeler from any listener, and the handler reads the canvas after it (#346, #373,
   * #380).
   */
  tearDownAfterHandler(teardown: () => void): void {
    if (this.#handlerGoesOn) queueMicrotask(teardown);
    else teardown();
  }

  #endDrop(): void {
    const ending = this.#drop;
    this.#drop = undefined;
    ending?.end();
  }

  #endCall(ending: RunningAction | undefined): void {
    if (this.#call === ending) this.#call = undefined;
    ending?.end();
  }

  static #startAction(): RunningAction {
    let end = (): void => undefined;
    const ended = new Promise<void>((resolve) => {
      end = resolve;
    });
    return { ended, end };
  }
}
