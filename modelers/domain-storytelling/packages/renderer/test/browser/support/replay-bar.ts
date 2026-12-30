import type { CollaborativeDomainStoryModeler } from "../../../src/index.js";
import { keyOn } from "./pointer.js";

/** The bar of a running replay as a user finds it. */
export class ReplayBarOnCanvas {
  constructor(private readonly modeler: CollaborativeDomainStoryModeler) {}

  /** The bar, or null while no replay runs. */
  get element(): HTMLElement | null {
    return this.modeler.diagram.container.querySelector(".story-replay");
  }

  button(label: string): HTMLButtonElement {
    const button = this.element?.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
    if (!button) throw new Error(`the bar has no button ${label}`);
    return button;
  }

  readout(): string {
    return this.element?.querySelector(".story-replay-readout")?.textContent ?? "";
  }

  announced(): string {
    return this.modeler.diagram.container.querySelector('[role="status"]')?.textContent ?? "";
  }

  /** A key where the focus is. */
  press(key: string, init: KeyboardEventInit = {}): KeyboardEvent {
    return keyOn(document.activeElement ?? document.body, { key, ...init });
  }
}
