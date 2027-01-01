/**
 * Held pointer presses and placements from synthetic DOM events, which drive diagram-js's own
 * pointer handling the way a user's input does (after egon-core's `src/__tests__/helpers/pointer.ts`).
 * Each event goes where the browser delivers it and diagram-js listens for it: `mousedown` and
 * `mouseover` on the element under the pointer, `mousemove`, `mouseup` and `keyup` on the document.
 * A click carries `detail: 1` as a pointer's does: a click with detail 0 is what Enter or Space
 * sends, which creates at the free area's centre.
 */

/** A position in the page's client coordinates, as pointer events carry it. */
export interface ClientPoint {
  clientX: number;
  clientY: number;
}

export interface HeldPointer {
  /** Moves the pointer to `at`; a drop that needs a target names the graphics it lands on as `over`. */
  moveTo(at: ClientPoint, over?: Element): void;
  /** Drops where the pointer was last moved to. */
  release(): void;
}

export function centreOf(element: Element): ClientPoint {
  const rect = element.getBoundingClientRect();
  return { clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 };
}

function mouseEvent(type: string, at: ClientPoint, buttonDown: boolean, detail = 0): MouseEvent {
  return new MouseEvent(type, {
    ...at,
    button: 0,
    buttons: buttonDown ? 1 : 0,
    detail,
    bubbles: true,
    cancelable: true,
    view: window,
  });
}

function heldAt(start: ClientPoint, pressed: boolean): HeldPointer {
  let current = start;
  return {
    moveTo(at, over) {
      current = at;
      over?.dispatchEvent(mouseEvent("mouseover", at, pressed));
      document.dispatchEvent(mouseEvent("mousemove", at, pressed));
    },
    release() {
      if (!pressed) document.dispatchEvent(mouseEvent("mousedown", current, true));
      document.dispatchEvent(mouseEvent("mouseup", current, false));
    },
  };
}

/** A press on `target` that stays down until the test releases it; it focuses as a real one does. */
export function pressOn(target: Element, at: ClientPoint = centreOf(target)): HeldPointer {
  target.closest<HTMLElement | SVGElement>("[tabindex]")?.focus({ preventScroll: true });
  target.dispatchEvent(mouseEvent("mousedown", at, true));
  return heldAt(at, true);
}

/** A click of the pointer on `target`, such as a palette entry, whose preview then follows the pointer. */
export function clickOn(target: Element, at: ClientPoint = centreOf(target)): HeldPointer {
  target.dispatchEvent(mouseEvent("mousedown", at, true, 1));
  target.dispatchEvent(mouseEvent("mouseup", at, false, 1));
  target.dispatchEvent(mouseEvent("click", at, false, 1));
  return heldAt(at, false);
}

/** The click Enter or Space sends to a focused button: no pointer, detail 0. */
export function keyboardClickOn(target: Element): void {
  target.dispatchEvent(
    new MouseEvent("click", { bubbles: true, cancelable: true, view: window, detail: 0 }),
  );
}

/** Escape, released on the page, the way diagram-js cancels a drag. */
export function pressEscape(): void {
  document.dispatchEvent(
    new KeyboardEvent("keyup", { key: "Escape", bubbles: true, cancelable: true }),
  );
}

/** A key on the canvas `<svg>`, where diagram-js's keyboard listens. */
export function keyOn(target: Element, init: KeyboardEventInit): KeyboardEvent {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}

/** A double click the way diagram-js's interaction events take it. */
export function doubleClickOn(target: Element): void {
  const at = centreOf(target);
  target.dispatchEvent(mouseEvent("dblclick", at, false, 2));
}
