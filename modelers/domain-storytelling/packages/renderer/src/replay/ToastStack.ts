/** The gap between the islands of the chrome. */
const GAP = 12;

/**
 * The toasts of the host's chrome, which stand over the canvas in the middle of its lower edge, as
 * the replay's bar does. One that offers an undo stays until the user answers it.
 */
export class ToastStack {
  /** Only a host that shows toasts has one: the shell's web app, not an IDE. */
  readonly element: HTMLElement | null;

  constructor(chromeRoot: HTMLElement) {
    this.element = chromeRoot.querySelector<HTMLElement>('[data-chrome="toasts"]');
  }

  /** How far from the lower edge of `container` the bar clears the toasts, in px; 0 without one. */
  clearance(container: HTMLElement): number {
    const box = this.element?.getBoundingClientRect();
    if (!box || box.height === 0) return 0;
    return Math.max(0, container.getBoundingClientRect().bottom - box.top + GAP);
  }
}
