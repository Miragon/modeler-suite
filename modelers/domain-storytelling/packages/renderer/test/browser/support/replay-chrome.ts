import type { ReplayChrome } from "../../../src/index.js";

/** A host's chrome around a replay without the shell: its insets, its menu, its tooltips. */
export class TestReplayChrome implements ReplayChrome {
  /** Holds the toasts, as the shell's root does. */
  readonly root = document.createElement("div");
  readonly #toasts = document.createElement("div");
  #bottom = 64;
  #menuClosings = 0;
  readonly #tooltips = new Map<HTMLElement, string>();

  readonly menu = {
    close: () => {
      this.#menuClosings += 1;
    },
  };

  readonly tooltip = {
    attach: (control: HTMLElement, content: { label: string; shortcut?: string }) => {
      this.#tooltips.set(control, [content.label, content.shortcut].filter(Boolean).join(" "));
      return () => void this.#tooltips.delete(control);
    },
  };

  constructor() {
    this.#toasts.setAttribute("data-chrome", "toasts");
    this.root.append(this.#toasts);
  }

  /** A stack of toasts in the page, as high as the host's cards; 0 takes the last one away. */
  showToasts(height: number): void {
    document.body.append(this.root);
    this.#toasts.style.cssText = `position: fixed; left: 300px; top: ${756 - height}px; width: 400px; height: ${height}px;`;
  }

  fitInsets() {
    return { top: 88, right: 24, bottom: this.#bottom, left: 24 };
  }

  /** The bottom row now covers this much, as the shell's does once a narrow window raises it. */
  coverBottom(bottom: number): void {
    this.#bottom = bottom;
  }

  menuClosings(): number {
    return this.#menuClosings;
  }

  /** The tooltips the controls have now, each with the chip of its key. */
  tooltips(): readonly string[] {
    return [...this.#tooltips.values()];
  }
}
