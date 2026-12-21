import type { InteractionSurface } from "@miragon/modeler-api";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Dragging from "diagram-js/lib/features/dragging/Dragging";
import { type DragContext, Gesture } from "../viewer/index.js";

/** Ahead of every other listener of these drag events, so each of them reads the new value. */
const FIRST = 100_000;

/** `drag.init` corrects a value a failed cleanup left behind. */
const CHANGING_EVENTS = ["drag.init", "drag.move", "drag.ended", "drag.canceled"];

/** The contract's `interaction` surface over diagram-js's dragging; a viewer has none and stays false. */
export class InteractionTracker {
  readonly #listeners = new Set<(active: boolean) => void>();
  #stopped = false;
  #reported = false;
  readonly surface: InteractionSurface;

  constructor(
    eventBus: EventBus,
    private readonly dragging: Dragging | null,
  ) {
    this.surface = {
      active: () => this.#active(),
      onChange: (listener) => {
        if (this.#stopped) return () => undefined;
        this.#listeners.add(listener);
        return () => {
          this.#listeners.delete(listener);
        };
      },
    };
    if (dragging) eventBus.on(CHANGING_EVENTS, FIRST, () => this.#report());
  }

  /** Ends every delivery, also the one diagram-js's own cancel on destroy would make. */
  stop(): void {
    this.#stopped = true;
    this.#listeners.clear();
  }

  #active(): boolean {
    return !this.#stopped && new Gesture(this.dragging?.context() as DragContext).isUnderway();
  }

  #report(): void {
    const now = this.#active();
    if (this.#stopped || now === this.#reported) return;
    this.#reported = now;
    for (const listener of [...this.#listeners]) {
      // An earlier listener may have destroyed the modeler or unsubscribed this one.
      if (this.#listeners.has(listener)) InteractionTracker.#deliver(listener, now);
    }
  }

  /** An error thrown inside diagram-js's drag would abort it half-way, so it surfaces on its own. */
  static #deliver(listener: (active: boolean) => void, active: boolean): void {
    try {
      listener(active);
    } catch (error) {
      queueMicrotask(() => {
        throw error;
      });
    }
  }
}
