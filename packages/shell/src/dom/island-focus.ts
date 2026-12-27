import { Activation } from "./activation.js";

/**
 * Whether an island holds the focus as it shows or hides. WebKit and Firefox on macOS do not
 * focus a button on a pointer click, so a click on the start screen's "New diagram", "Show
 * example" or "Open a file…" or on the hint's "Insert example" leaves the focus on `<body>`, not
 * in the island that hands it to the canvas when it hides, also once the modeler has loaded the
 * file. Until the island shows or hides again, such a click counts as the island's focus while
 * nothing else has taken it.
 */
export class IslandFocus {
  #clickedByPointer = false;

  constructor(
    private readonly ownerDocument: Document,
    private readonly island: HTMLElement | undefined,
  ) {
    island?.addEventListener(
      "click",
      (event) => {
        if ((event.target as Element | null)?.closest?.("button")) {
          this.#clickedByPointer = new Activation(event).byPointer();
        }
      },
      true,
    );
  }

  /** Whether the island held the focus; forgets the click it counted. */
  held(): boolean {
    const active = this.ownerDocument.activeElement;
    const focusNowhere = active === null || active === this.ownerDocument.body;
    const held =
      (this.island?.contains(active) ?? false) || (this.#clickedByPointer && focusNowhere);
    this.#clickedByPointer = false;
    return held;
  }
}
