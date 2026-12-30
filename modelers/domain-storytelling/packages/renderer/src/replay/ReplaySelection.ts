import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type { Injector } from "didi";

/** What egon-core marks an element with that a replay does not show yet. */
const HIDDEN = "egon-replay-hidden";
/** Behind diagram-js's own listeners, so the context pad opens last on what stays selected. */
const AFTER_DIAGRAM_JS = 250;

/**
 * Keeps what a replay hides out of the selection. egon-core lets "Select all" take the hidden
 * elements too, so Delete would remove a story of which the user sees one sentence. Goes with
 * https://github.com/Miragon/egon-core/issues/513.
 */
export class ReplaySelection {
  readonly #eventBus: EventBus;
  readonly #elements: ElementRegistry;
  readonly #selection: Selection;

  constructor(session: Injector) {
    this.#eventBus = session.get<EventBus>("eventBus");
    this.#elements = session.get<ElementRegistry>("elementRegistry");
    this.#selection = session.get<Selection>("selection");
    this.#eventBus.on("selection.changed", AFTER_DIAGRAM_JS, this.dropHidden);
  }

  /** Also after a step back, which hides what may be selected. */
  readonly dropHidden = (): void => {
    const selected = this.#selection.get();
    const shown = selected.filter(
      (element) => !this.#elements.getGraphics(element)?.classList.contains(HIDDEN),
    );
    if (shown.length < selected.length) this.#selection.select(shown);
  };

  detach(): void {
    this.#eventBus.off("selection.changed", this.dropHidden);
  }
}
