import type Canvas from "diagram-js/lib/core/Canvas";
import type EventBus from "diagram-js/lib/core/EventBus";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type Dragging from "diagram-js/lib/features/dragging/Dragging";
import type ToolManager from "diagram-js/lib/features/tool-manager/ToolManager";
import type { ElementLike } from "diagram-js/lib/core/Types";
import type { Element } from "diagram-js/lib/model/Types";
import { toPoint } from "diagram-js/lib/util/Event";

/** Fired with `{ active }` each time a gesture starts or ends (`VcGestures.isActive()`). */
export const GESTURE_CHANGED_EVENT = "valueChain.gesture.changed";

const FIRST = 100_000;

const LAST = -100_000;

export const PAN_PREFIX = "hand.move";

/** Drags that hold no element (an armed palette tool, a pan): an import leaves them running. */
const NO_GESTURE_PREFIXES: ReadonlySet<string> = new Set([
  "lasso.selection",
  "hand",
  PAN_PREFIX,
  "spaceTool.selection",
  "global-connect",
]);

const GLOBAL_CONNECT_TOOL = "global-connect";

/** Before a command, redo or undo changes the diagram; emptying the history fires neither. */
const COMMAND_STARTS = ["commandStack.execute", "commandStack.revert"];

/** The steps after which the handler of the user's input goes on with the diagram. */
const HANDLER_GOES_ON_EVENTS = [
  "drag.init",
  "drag.start",
  "drag.end",
  "drag.cancel",
  "drag.cleanup",
  ...COMMAND_STARTS,
];

interface Point {
  x: number;
  y: number;
}

interface DragContext {
  prefix: string;
  active: boolean;
  globalStart: Point;
  localStart: Point;
  payload: { originalEvent?: Event; previousSelection?: ElementLike[] };
}

interface ConnectInitEvent {
  context: { start: Element };
}

/**
 * The user's gestures on the canvas: whether one runs (contract 1.5 `interaction`), ending it
 * before an import (diagram-js keeps a drag across `diagram.clear`, and its drop would throw on
 * removed shapes), and holding back what replaces the diagram while a user action runs.
 */
export default class VcGestures {
  static $inject = ["eventBus", "dragging", "toolManager", "elementRegistry", "canvas"];

  private dropping: DragContext | null = null;
  private activating: DragContext | null = null;
  private handlerGoesOn = false;
  private gesture: DragContext | null = null;
  private commandRunning = false;
  private scrollingPan: DragContext | null = null;
  private runningHeldWork = false;
  private readonly afterUserActionQueue: (() => void)[] = [];
  private flushQueued = false;

  // oxlint-disable-next-line max-params -- didi injects the services by position
  constructor(
    private readonly eventBus: EventBus,
    private readonly dragging: Dragging,
    toolManager: ToolManager,
    private readonly elementRegistry: ElementRegistry,
    private readonly canvas: Canvas,
  ) {
    // A refused start never shows as a gesture; a listener that ended the drag stops the move.
    eventBus.on("drag.move", FIRST, () => {
      this.activating = null;
      const drag = this.context();
      this.noteDrag();
      if (this.context() === drag) return undefined;
      return false;
    });
    // Between start and first move diagram-js empties the selection and reads the drag again (#336).
    eventBus.on("drag.start", FIRST, () => {
      this.activating = this.context();
    });
    eventBus.on(HANDLER_GOES_ON_EVENTS, FIRST, () => this.noteHandlerGoesOn());
    eventBus.on("drag.end", FIRST, () => {
      this.dropping = this.context();
    });
    eventBus.on(["drag.ended", "drag.canceled"], FIRST, () => {
      this.dropping = null;
      this.endGesture();
      if (this.afterUserActionQueue.length > 0) this.queueFlush();
    });
    // The handler that ran a command goes on after it (selects, opens the label editor, drags).
    eventBus.on(COMMAND_STARTS, FIRST, () => this.noteCommand());
    // A listener that throws in the cleanup keeps diagram-js from announcing the drag's end.
    eventBus.on("drag.cleanup", FIRST, () => {
      const cleaned = this.context();
      queueMicrotask(() => {
        if (this.gesture === cleaned && this.context() !== cleaned) this.endGesture();
      });
    });
    // The armed connect tool starts from the pressed shape, which an import may have removed; a
    // connect refused at init never ends, so the tool that waits for its end is put down here.
    eventBus.on("connect.init", FIRST, (event: ConnectInitEvent) => {
      const { start } = event.context;
      if (elementRegistry.get(start.id) === start) return undefined;
      if (toolManager.isActive(GLOBAL_CONNECT_TOOL)) toolManager.setActive(null);
      return false;
    });
    // At once after each view change: the canvas runs without `deferUpdate`.
    eventBus.on("canvas.viewbox.changed", () => {
      if (this.context() !== this.scrollingPan) this.anchorPanToView();
    });
    // Not after the pan's own scroll: diagram-js rounds it to whole units, and re-anchoring would
    // add the rounding up (a slow pan above 200 % would not move). Told apart by the drag, not by a
    // flag that a throwing listener could leave set.
    eventBus.on(`${PAN_PREFIX}.move`, FIRST, () => {
      this.scrollingPan = this.context();
    });
    eventBus.on(`${PAN_PREFIX}.move`, LAST, () => {
      this.scrollingPan = null;
    });
    eventBus.on("import.render.done", () => this.holdImportedSelection());
  }

  /**
   * Whether the user holds a gesture: a drag that works on the diagram, from its first move to its
   * drop or cancel. A press inside the drag threshold, an armed palette tool and a pan are none.
   */
  isActive(): boolean {
    return this.gesture !== null;
  }

  /** Whether a drop is being applied right now: between its release and the end of its drag. */
  isDropping(): boolean {
    return this.dropping !== null && this.context() === this.dropping;
  }

  /**
   * Runs `work` at once, or once the running user action (a drop, a drag's activation, a command)
   * has finished, so that nothing it still runs meets a replaced diagram. Held work runs in order.
   */
  afterUserAction(work: () => void): void {
    if (this.afterUserActionQueue.length === 0 && !this.isUserActionRunning()) {
      work();
      return;
    }
    this.afterUserActionQueue.push(work);
    this.queueFlush();
  }

  /**
   * Runs the held work at once, ahead of a synchronous import: held behind a host's own command, a
   * `clear()` or import would otherwise replace what the later import drew.
   */
  runHeldWork(): void {
    if (!this.runningHeldWork) this.flushAfterUserAction(true);
  }

  /**
   * Runs `teardown` (the modeler's destroy) at once, or once the handler of the user's input has
   * returned: diagram-js's drag and command handlers read the canvas after their listeners, and a
   * destroy from one of those made them throw (#346, #373, #380).
   */
  tearDownAfterHandler(teardown: () => void): void {
    if (this.handlerGoesOn) queueMicrotask(teardown);
    else teardown();
  }

  /**
   * Ends a running gesture the way Escape does. An armed palette tool and a pan run on; a drop being
   * applied is left to finish, told apart by its drag, not by a flag a throwing listener could leave
   * set.
   */
  cancel(): void {
    const gesture = this.context();
    if (!gesture || gesture === this.dropping || NO_GESTURE_PREFIXES.has(gesture.prefix)) return;
    this.dragging.cancel(false);
  }

  private context(): DragContext | null {
    return this.dragging.context() as DragContext | null;
  }

  private noteDrag(): void {
    const drag = this.context();
    if (drag === this.gesture) return;
    this.endGesture();
    if (!drag?.active || NO_GESTURE_PREFIXES.has(drag.prefix)) return;
    this.gesture = drag;
    this.eventBus.fire(GESTURE_CHANGED_EVENT, { active: true });
  }

  private endGesture(): void {
    if (!this.gesture) return;
    this.gesture = null;
    this.eventBus.fire(GESTURE_CHANGED_EVENT, { active: false });
  }

  private isUserActionRunning(): boolean {
    return this.commandRunning || this.isDropping() || this.isActivating();
  }

  private isActivating(): boolean {
    return this.activating !== null && this.context() === this.activating;
  }

  /** A microtask runs only once the handler of the user's input has returned. */
  private noteHandlerGoesOn(): void {
    if (this.handlerGoesOn) return;
    this.handlerGoesOn = true;
    queueMicrotask(() => {
      this.handlerGoesOn = false;
    });
  }

  private noteCommand(): void {
    if (this.commandRunning) return;
    this.commandRunning = true;
    queueMicrotask(() => {
      this.commandRunning = false;
      this.flushAfterUserAction();
    });
  }

  /** A microtask runs once the drop or the drag's activation that queued it is through. */
  private queueFlush(): void {
    if (this.flushQueued) return;
    this.flushQueued = true;
    queueMicrotask(() => {
      this.flushQueued = false;
      this.flushAfterUserAction();
    });
  }

  private flushAfterUserAction(evenWhileRunning = false): void {
    while (
      this.afterUserActionQueue.length > 0 &&
      (evenWhileRunning || !this.isUserActionRunning())
    ) {
      const work = this.afterUserActionQueue.shift();
      this.runningHeldWork = true;
      try {
        work?.();
      } catch (error) {
        reportError(error);
      } finally {
        this.runningHeldWork = false;
      }
    }
  }

  /**
   * After a view change the pan did not make (an import's fit, a host's restore, L5), its next move
   * would put the old view back: it starts again from the diagram point now under the pointer.
   */
  private anchorPanToView(): void {
    const pan = this.context();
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

  /**
   * A drag that runs on across an import brings back its earlier selection when it ends: it holds
   * the imported elements of the same ids, since the selection refuses the removed ones.
   */
  private holdImportedSelection(): void {
    const drag = this.dragging.context() as DragContext | null;
    const held = drag?.payload.previousSelection;
    if (!drag || !held) return;
    drag.payload.previousSelection = held
      .map((element) => this.elementRegistry.get(element.id))
      .filter((element): element is ElementLike => element !== undefined);
  }
}
