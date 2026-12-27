import type Canvas from "diagram-js/lib/core/Canvas";
import { isKeyboardClick } from "@miragon/modeler-diagram-js";

/** The canvas's keyboard focus around the chrome's entries. */
export class CanvasFocus {
  constructor(private readonly canvas: Canvas) {}

  /**
   * After an entry's action (guide §5.5, §5.8): a pointer press leaves the focus on the entry, where
   * no canvas key acts. Enter or Space keep it there, unless the entry went away.
   */
  handBack(event: Event): void {
    const ownerDocument = this.canvas.getContainer().ownerDocument;
    const focused = ownerDocument.activeElement;
    if (!isKeyboardClick(event) || focused === null || focused === ownerDocument.body) {
      this.canvas.focus();
    }
  }

  /**
   * Calls `onDrop` when a focused element inside `scope` left the DOM, while the document has the
   * focus. Chromium reports the removal as a `focusout` while the element is still connected, so a
   * `focusout` forgets it only if it is still there right after.
   */
  watchDropped(scope: HTMLElement, onDrop: (lost: Element) => void): () => void {
    const ownerDocument = scope.ownerDocument;
    let focused: Element | null = null;
    const remember = (event: FocusEvent): void => {
      focused = event.target as Element | null;
    };
    const forget = (event: FocusEvent): void => {
      const left = event.target;
      queueMicrotask(() => {
        if (focused === left && focused?.isConnected) focused = null;
      });
    };
    const observer = new MutationObserver(() => {
      const lost = focused;
      if (!lost || lost.isConnected) return;
      focused = null;
      if (ownerDocument.activeElement === ownerDocument.body && ownerDocument.hasFocus()) {
        onDrop(lost);
      }
    });
    scope.addEventListener("focusin", remember);
    scope.addEventListener("focusout", forget);
    observer.observe(scope, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      scope.removeEventListener("focusin", remember);
      scope.removeEventListener("focusout", forget);
    };
  }
}
