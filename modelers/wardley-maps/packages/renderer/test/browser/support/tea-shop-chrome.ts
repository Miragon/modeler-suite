import type { WardleyViewerOptions } from "../../../src/index.js";

// The tea shop map and the steps the chrome tests drive it with: the palette, the context pad, the
// pickers and the link editors of a Modeler mounted without the shell.

export const TEA_SHOP = `title Tea Shop
anchor Business [0.95, 0.63]
component Cup of Tea [0.79, 0.61]
component Kettle [0.43, 0.35]
component Power [0.10, 0.70]
pioneers [0.60, 0.05, 0.45, 0.25]
Business -> Cup of Tea
Cup of Tea -> Kettle
Kettle -> Power`;

export type LinkHandlers = Pick<
  WardleyViewerOptions,
  "openRelativeLink" | "openExternalLink" | "chooseLinkTarget"
>;

export function mapWithLinkedKettle(address: string): string {
  return `title Linked
url Spec [${address}]
component Kettle [0.43, 0.35] url(Spec)`;
}

export function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
}

export function padEntry(pad: HTMLElement, action: string): HTMLElement | null {
  return pad.querySelector<HTMLElement>(`.entry[data-action="${action}"]`);
}

export function pressKey(target: HTMLElement, key: string): KeyboardEvent {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
}

/** A click with a mouse, pen or finger: `detail` 1, where Enter and Space give 0. */
export function pointerClick(target: HTMLElement): void {
  const box = target.getBoundingClientRect();
  target.dispatchEvent(
    new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      detail: 1,
      clientX: box.left + box.width / 2,
      clientY: box.top + box.height / 2,
    }),
  );
}

export function contains(outer: DOMRect, inner: DOMRect): boolean {
  return (
    inner.left >= outer.left - 0.5 &&
    inner.right <= outer.right + 0.5 &&
    inner.top >= outer.top - 0.5 &&
    inner.bottom <= outer.bottom + 0.5
  );
}
