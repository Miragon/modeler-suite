import type EventBus from "diagram-js/lib/core/EventBus";

/** Which ends hide entries, for the fades in the renderer's stylesheet: "start", "end" or both. */
const HIDDEN_ENTRIES = "data-hidden-entries";

/** How far a fade reaches into the palette, with the room a focus ring takes. */
const FADE_WIDTH = 36;

/**
 * Lets a story with many icons reach them all. Where the palette is wider than its host, the
 * chrome scrolls it sideways without a visible bar (guide §5.15), but diagram-js gives every wheel
 * over the palette to the canvas, which then moves instead. So a palette that holds more than it
 * shows takes the wheel itself, an upright one sideways, and says at which end entries are hidden.
 * An entry the keyboard reaches comes clear of the fade there, which the browser leaves it under.
 */
export default class StoryPaletteScroll {
  static $inject = ["eventBus"];

  readonly #resizes = new ResizeObserver(() => this.#showWhatIsHidden());
  #palette: HTMLElement | undefined;

  constructor(eventBus: EventBus) {
    eventBus.on("palette.create", ({ container }: { container: HTMLElement }) =>
      this.#follow(container),
    );
    eventBus.on("palette.changed", () => this.#showWhatIsHidden());
    eventBus.on("diagram.destroy", () => this.#resizes.disconnect());
  }

  #follow(palette: HTMLElement): void {
    this.#palette = palette;
    palette.addEventListener("scroll", () => this.#showWhatIsHidden());
    palette.addEventListener("wheel", (event) => this.#scrollSideways(event, palette), {
      passive: false,
    });
    palette.addEventListener("focusin", ({ target }) => {
      if (target instanceof HTMLElement && target.matches(".entry:focus-visible"))
        StoryPaletteScroll.#clearOfFades(target, palette);
    });
    this.#resizes.observe(palette);
  }

  static #clearOfFades(entry: HTMLElement, palette: HTMLElement): void {
    const shown = palette.getBoundingClientRect();
    const { left, right } = entry.getBoundingClientRect();
    const hiddenAtTheStart = shown.left + FADE_WIDTH - left;
    const hiddenAtTheEnd = right - (shown.right - FADE_WIDTH);
    if (hiddenAtTheStart > 0) palette.scrollLeft -= hiddenAtTheStart;
    else if (hiddenAtTheEnd > 0) palette.scrollLeft += hiddenAtTheEnd;
  }

  /** A wheel with Ctrl or Cmd still zooms the canvas, as it does everywhere else on it. */
  #scrollSideways(event: WheelEvent, palette: HTMLElement): void {
    if (event.ctrlKey || event.metaKey || !palette.hasAttribute(HIDDEN_ENTRIES)) return;
    event.preventDefault();
    event.stopPropagation();
    const sideways = Math.abs(event.deltaX) > Math.abs(event.deltaY);
    palette.scrollLeft += sideways ? event.deltaX : event.deltaY;
  }

  #showWhatIsHidden(): void {
    const palette = this.#palette;
    if (!palette) return;
    const hiddenAtTheEnd = palette.scrollWidth - palette.clientWidth - palette.scrollLeft;
    const ends = [
      ...(palette.scrollLeft > 1 ? ["start"] : []),
      ...(hiddenAtTheEnd > 1 ? ["end"] : []),
    ];
    if (ends.length > 0) palette.setAttribute(HIDDEN_ENTRIES, ends.join(" "));
    else palette.removeAttribute(HIDDEN_ENTRIES);
  }
}
