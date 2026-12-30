import { isUnhandledKey, targetsCanvas } from "@miragon/modeler-diagram-js";
import type Canvas from "diagram-js/lib/core/Canvas";
import type Dragging from "diagram-js/lib/features/dragging/Dragging";
import type { Injector } from "didi";

/** What the keys and the bar do to a running replay. */
export interface ReplayControls {
  previous(): void;
  next(): void;
  first(): void;
  last(): void;
  showGroups(shown: boolean): void;
  exit(): void;
}

const CONTROL_OF_KEY: ReadonlyMap<string, "previous" | "next" | "first" | "last" | "exit"> =
  new Map([
    ["ArrowLeft", "previous"],
    ["PageUp", "previous"],
    ["ArrowRight", "next"],
    ["PageDown", "next"],
    ["Home", "first"],
    ["End", "last"],
    ["Escape", "exit"],
  ]);

/**
 * The keys of a running replay, on its bar and on the canvas. They are taken before the canvas's
 * own keyboard, where an arrow key would move the selection, a change that ends the replay.
 */
export class ReplayKeys {
  readonly #container: HTMLElement;
  readonly #bar: HTMLElement;
  readonly #session: () => Injector;
  readonly #controls: ReplayControls;

  constructor(
    container: HTMLElement,
    bar: HTMLElement,
    session: () => Injector,
    controls: ReplayControls,
  ) {
    this.#container = container;
    this.#bar = bar;
    this.#session = session;
    this.#controls = controls;
    container.addEventListener("keydown", this.#onKeydown, true);
  }

  detach(): void {
    this.#container.removeEventListener("keydown", this.#onKeydown, true);
  }

  readonly #onKeydown = (event: KeyboardEvent): void => {
    if (!isUnhandledKey(event) || ReplayKeys.#isModified(event)) return;
    const control = CONTROL_OF_KEY.get(event.key);
    if (control === undefined || !this.#isAimedAtReplay(event)) return;
    if (control === "exit" && this.#endsDrag()) return;
    event.preventDefault();
    event.stopPropagation();
    this.#controls[control]();
  };

  #isAimedAtReplay(event: KeyboardEvent): boolean {
    return (
      (event.target instanceof Node && this.#bar.contains(event.target)) ||
      targetsCanvas(event, this.#session().get<Canvas>("canvas"))
    );
  }

  /** Escape first ends what the pointer holds, such as an armed lasso. */
  #endsDrag(): boolean {
    return Boolean(this.#session().get<Dragging | null>("dragging", false)?.context());
  }

  static #isModified(event: KeyboardEvent): boolean {
    return event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;
  }
}
