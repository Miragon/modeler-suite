import type Canvas from "diagram-js/lib/core/Canvas";
import { canvasSvg, isRendered, isUnhandledKey } from "@miragon/modeler-diagram-js";

/** A keydown, and whether it is aimed at the canvas or another root and still free to act on. */
export class AimedKey {
  readonly #event: KeyboardEvent;

  constructor(event: KeyboardEvent) {
    this.#event = event;
  }

  /**
   * Whether the keydown is aimed at `root` or an element inside it and still free to act on. A keydown
   * without a key (autofill), one a listener before this one took, and IME composition stay with the
   * page, and so does a key inside an `inert` subtree or on a `root` that an ancestor with
   * `display: none` or `visibility: hidden` hides: Chromium moves the focus off an element the host
   * made inert or hid only at its next rendering update, so until then the key still reaches it.
   */
  isAimedAt(root: Node | null | undefined): boolean {
    const target = this.#event.target;
    return (
      isUnhandledKey(this.#event) &&
      target instanceof Node &&
      !!root?.contains(target) &&
      !AimedKey.#liesInInertSubtree(target) &&
      (!(root instanceof Element) || isRendered(root))
    );
  }

  static #liesInInertSubtree(node: Node): boolean {
    const element = node instanceof Element ? node : node.parentElement;
    return !!element?.closest("[inert]");
  }

  /**
   * A key is the canvas's only while the canvas `<svg>` has the focus, as with diagram-js' own
   * keyboard: the svg holds no editor, palette, context pad or popup, so they keep their keys, and so
   * do a host's controls inside the container or next to it, a page with nothing focused and a canvas
   * the host made inert or hid.
   */
  isCanvasKey(canvas: Canvas): boolean {
    return this.isAimedAt(canvasSvg(canvas));
  }
}

/**
 * Whether the user last used the pointer or the keyboard on the page, from its construction on
 * until `dispose()`. Editors opened with the pointer hand focus back without the keyboard focus
 * ring.
 */
export class InputModality {
  #lastInteraction: "pointer" | "keyboard" = "pointer";
  readonly #document: Document;

  constructor(document: Document) {
    this.#document = document;
    document.addEventListener("pointerdown", this.#onPointer, true);
    document.addEventListener("mousedown", this.#onPointer, true);
    document.addEventListener("keydown", this.#onKeydown, true);
  }

  lastWasPointer(): boolean {
    return this.#lastInteraction === "pointer";
  }

  dispose(): void {
    this.#document.removeEventListener("pointerdown", this.#onPointer, true);
    this.#document.removeEventListener("mousedown", this.#onPointer, true);
    this.#document.removeEventListener("keydown", this.#onKeydown, true);
  }

  readonly #onPointer = (): void => {
    this.#lastInteraction = "pointer";
  };

  readonly #onKeydown = (event: KeyboardEvent): void => {
    // Typing into an editor says nothing about how it was opened.
    if (!(event.target instanceof HTMLElement && event.target.closest("input, textarea"))) {
      this.#lastInteraction = "keyboard";
    }
  };
}
