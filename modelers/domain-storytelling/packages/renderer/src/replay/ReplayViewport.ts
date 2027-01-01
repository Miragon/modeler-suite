import type { FreeAreaInsets } from "@miragon/modeler-api";
import type Canvas from "diagram-js/lib/core/Canvas";

/** What egon-core marks a replay step's own elements with. */
const CURRENT_VISUALS = ".djs-element.egon-replay-current > .djs-visual";
/** The gap between the sentence and the bar, the one between the islands of the chrome. */
const BAR_GAP = 12;

/** A box in px from the canvas container's top left corner. */
interface ScreenBox {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** Keeps the sentence a replay tells in the part of the canvas its bar and the chrome leave free. */
export class ReplayViewport {
  readonly #canvas: Canvas;

  constructor(canvas: Canvas) {
    this.#canvas = canvas;
  }

  /**
   * Moves the view as little as it takes to show the whole sentence, and zooms out where it is
   * larger than the free area. A sentence in view moves nothing. The change goes through the
   * session's own canvas, so egon-core counts it as the host's.
   */
  revealCurrentSentence(insets: FreeAreaInsets, bar: HTMLElement): void {
    const sentence = this.#currentSentence();
    const free = this.#freeBox(insets, bar);
    if (!sentence || free.right <= free.left || free.bottom <= free.top) return;
    const width = sentence.right - sentence.left;
    const height = sentence.bottom - sentence.top;
    const shrink = Math.min(1, (free.right - free.left) / width, (free.bottom - free.top) / height);
    const left = ReplayViewport.#within(sentence.left, free.left, free.right - width * shrink);
    const top = ReplayViewport.#within(sentence.top, free.top, free.bottom - height * shrink);
    if (shrink === 1 && left === sentence.left && top === sentence.top) return;

    const { x, y, scale, outer } = this.#canvas.viewbox();
    const shrunk = scale * shrink;
    this.#canvas.viewbox({
      x: x + sentence.left / scale - left / shrunk,
      y: y + sentence.top / scale - top / shrunk,
      width: outer.width / shrunk,
      height: outer.height / shrunk,
    });
  }

  #currentSentence(): ScreenBox | undefined {
    const container = this.#canvas.getContainer();
    const origin = container.getBoundingClientRect();
    const boxes = [...container.querySelectorAll(CURRENT_VISUALS)]
      .map((visual) => visual.getBoundingClientRect())
      .filter(({ width, height }) => width > 0 || height > 0);
    if (boxes.length === 0) return undefined;
    return {
      left: Math.min(...boxes.map((box) => box.left)) - origin.left,
      top: Math.min(...boxes.map((box) => box.top)) - origin.top,
      right: Math.max(...boxes.map((box) => box.right)) - origin.left,
      bottom: Math.max(...boxes.map((box) => box.bottom)) - origin.top,
    };
  }

  #freeBox(insets: FreeAreaInsets, bar: HTMLElement): ScreenBox {
    const container = this.#canvas.getContainer().getBoundingClientRect();
    return {
      left: insets.left,
      top: insets.top,
      right: container.width - insets.right,
      bottom: bar.getBoundingClientRect().top - container.top - BAR_GAP,
    };
  }

  static #within(value: number, lowest: number, highest: number): number {
    return Math.max(lowest, Math.min(value, highest));
  }
}
