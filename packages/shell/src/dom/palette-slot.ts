import { Activation } from "./activation.js";
import type { ShellTooltip } from "./tooltip.js";
import type { PaletteReadOnlyState, PaletteRegistration } from "./types.js";

export interface PaletteSlotContext {
  readonly tooltip: ShellTooltip;
  readonly resizeObserver: ResizeObserver | undefined;
  /** Hands the focus to the canvas (guide §5.8). */
  focusCanvas(): void;
  /** A palette came or went: the top row decides again. */
  onChange(): void;
}

interface RegisteredPalette {
  readonly registration: PaletteRegistration;
  readonly detachTooltip: () => void;
  readonly detachFocus: () => void;
}

/**
 * The one palette a mounted shell holds: its tooltip, its size in the top row and its read-only
 * state.
 */
export class PaletteSlot {
  #palette: RegisteredPalette | undefined;

  constructor(private readonly context: PaletteSlotContext) {}

  get element(): HTMLElement | undefined {
    return this.#palette?.registration.element;
  }

  setReadOnly(state: PaletteReadOnlyState): void {
    this.#palette?.registration.setReadOnly(state);
  }

  /** Takes the palette in place of the one before; returns the function that lets it go. */
  register(registration: PaletteRegistration, readOnly: PaletteReadOnlyState): () => void {
    const { tooltip, resizeObserver, onChange } = this.context;
    this.unregister();
    const registered: RegisteredPalette = {
      registration,
      detachTooltip: tooltip.delegate(registration.element, ".entry", (entry) =>
        registration.entryTooltip(entry),
      ),
      detachFocus: this.#handFocusBackFrom(registration.element),
    };
    this.#palette = registered;
    resizeObserver?.observe(registration.element);
    registration.setReadOnly(readOnly);
    onChange();
    return () => {
      if (this.#palette !== registered) return;
      this.unregister();
      onChange();
    };
  }

  unregister(): void {
    const palette = this.#palette;
    if (!palette) return;
    palette.detachTooltip();
    palette.detachFocus();
    this.context.resizeObserver?.unobserve(palette.registration.element);
    this.#palette = undefined;
  }

  /**
   * A palette entry clicked or dragged with a pointer hands the focus to the canvas once
   * diagram-js has run it: its click and dragstart delegates sit on the same element and were
   * bound first. Enter and Space (the skin's synthetic click) leave it on the entry.
   */
  #handFocusBackFrom(element: HTMLElement): () => void {
    const onActivation = (event: Event): void => {
      if (event.type === "click" && !new Activation(event).byPointer()) return;
      const entry = (event.target as Element | null)?.closest?.(".entry");
      if (entry && element.contains(entry)) this.context.focusCanvas();
    };
    element.addEventListener("click", onActivation);
    element.addEventListener("dragstart", onActivation);
    return () => {
      element.removeEventListener("click", onActivation);
      element.removeEventListener("dragstart", onActivation);
    };
  }
}
