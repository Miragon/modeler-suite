/*
 * Keeps the selected element (with its context pad) clear of the inspector that edits it, by
 * gliding the canvas out from under the side panel or the bottom sheet (Team Topologies'
 * `keepSelectionVisible`, in plain DOM).
 */
import type Canvas from "diagram-js/lib/core/Canvas";
import type { Element } from "diagram-js/lib/model/Types";

/** `--cd-shell-einpassen-seite`: from the container's sides and from the side panel. */
const FREE_AREA_SIDE = 24;
/** `--cd-shell-einpassen-oben-schmal`: up to 760px the palette takes the second row. */
const NARROW_FREE_AREA_TOP = 140;
/** Above the bottom sheet: the fit inset is its top edge plus 12. */
const SHEET_GAP = 12;
/** diagram-js places the pad with a rounded zoom; a pad a pixel past the edge would flip. */
const ROUNDING_SLACK = 1;
/** diagram-js places the context pad this many diagram units to the right of the element. */
const CONTEXT_PAD_MARGIN = 8;
const CONTEXT_PAD_FALLBACK_WIDTH = 40;
/** Matches --cd-motion-base. */
const PAN_DURATION_MS = 250;

interface ScreenBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Brings a selection out from under the inspector's panel. Waits until the pointer is released, so
 * a press that starts a drag never moves the canvas under the cursor, and while the label editor is
 * open, since a pan would commit it.
 */
export class SelectionVisibility implements SelectionKeeper {
  readonly #canvas: Canvas;
  readonly #panel: HTMLElement;
  readonly #isDragging: () => boolean;
  readonly #view: Window;
  #pointerDown = false;
  #frame = 0;
  #stopGlide: () => void = () => undefined;
  #pending: readonly Element[] | undefined;

  constructor(canvas: Canvas, panel: HTMLElement, isDragging: () => boolean) {
    this.#canvas = canvas;
    this.#panel = panel;
    this.#isDragging = isDragging;
    this.#view = panel.ownerDocument.defaultView ?? window;
    this.#view.addEventListener("pointerdown", this.#press, true);
    this.#view.addEventListener("pointerup", this.#release, true);
    this.#view.addEventListener("pointercancel", this.#release, true);
  }

  static #prefersReducedMotion(view: Window): boolean {
    try {
      return view.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  }

  /** The shift that moves [start, end] inside [min, max]; when it can't fit, the start stays visible. */
  static #shiftInto(start: number, end: number, min: number, max: number): number {
    if (end > max) return Math.max(max - end, min - start);
    if (start < min) return Math.min(min - start, max - end);
    return 0;
  }

  static #selectionWithPad(canvas: Canvas, selected: readonly Element[]): ScreenBox | undefined {
    let box: ScreenBox | undefined;
    for (const element of selected) {
      // A relationship's label is its secondary graphics, in the labels layer; a relationship
      // without text draws an empty one, which has no box.
      const parts = [canvas.getGraphics(element.id), canvas.getGraphics(element.id, true)];
      for (const graphics of parts as (SVGElement | undefined)[]) {
        if (!graphics) continue;
        const { left, top, right, bottom, width, height } = graphics.getBoundingClientRect();
        if (width === 0 && height === 0) continue;
        box = box
          ? {
              left: Math.min(box.left, left),
              top: Math.min(box.top, top),
              right: Math.max(box.right, right),
              bottom: Math.max(box.bottom, bottom),
            }
          : { left, top, right, bottom };
      }
    }
    if (!box) return undefined;
    const pad = canvas.getContainer().querySelector<HTMLElement>(".djs-context-pad.open");
    const padWidth = pad?.offsetWidth || CONTEXT_PAD_FALLBACK_WIDTH;
    const padLeft = box.right + CONTEXT_PAD_MARGIN * canvas.viewbox().scale;
    return { ...box, right: Math.max(box.right, padLeft + padWidth) };
  }

  /** The panel's box once its entrance animation, a translation (guide §5.11), has ended. */
  static #restingBox(panel: HTMLElement): DOMRect {
    const box = panel.getBoundingClientRect();
    const transform = getComputedStyle(panel).transform;
    if (!transform || transform === "none" || typeof DOMMatrixReadOnly === "undefined") return box;
    const { m41: translateX, m42: translateY } = new DOMMatrixReadOnly(transform);
    return new DOMRect(box.x - translateX, box.y - translateY, box.width, box.height);
  }

  static #panOutFromUnder(
    canvas: Canvas,
    selected: readonly Element[],
    panel: HTMLElement,
  ): { dx: number; dy: number } {
    const container = canvas.getContainer().getBoundingClientRect();
    const panelRect = SelectionVisibility.#restingBox(panel);
    const box = SelectionVisibility.#selectionWithPad(canvas, selected);
    if (!box || panelRect.width === 0) return { dx: 0, dy: 0 };
    const freeLeft = container.left + FREE_AREA_SIDE;
    if (panelRect.width > container.width * 0.6) {
      const freeRight = container.right - FREE_AREA_SIDE;
      return {
        dx: SelectionVisibility.#shiftInto(
          box.left,
          box.right,
          freeLeft + ROUNDING_SLACK,
          freeRight - ROUNDING_SLACK,
        ),
        dy: SelectionVisibility.#shiftInto(
          box.top,
          box.bottom,
          container.top + NARROW_FREE_AREA_TOP + ROUNDING_SLACK,
          panelRect.top - SHEET_GAP - ROUNDING_SLACK,
        ),
      };
    }
    const freeRight = panelRect.left - FREE_AREA_SIDE;
    const reachesPanel =
      box.right > freeRight &&
      box.left < panelRect.right &&
      box.bottom > panelRect.top &&
      box.top < panelRect.bottom;
    if (!reachesPanel) return { dx: 0, dy: 0 };
    const dx = SelectionVisibility.#shiftInto(
      box.left,
      box.right,
      freeLeft + ROUNDING_SLACK,
      freeRight - ROUNDING_SLACK,
    );
    return { dx: Math.min(0, dx), dy: 0 };
  }

  static #glide(canvas: Canvas, dx: number, dy: number, view: Window): () => void {
    if (SelectionVisibility.#prefersReducedMotion(view)) {
      canvas.scroll({ dx, dy });
      return () => undefined;
    }
    const start = view.performance.now();
    let moved = { x: 0, y: 0 };
    let frame = 0;
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / PAN_DURATION_MS);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = { x: dx * eased, y: dy * eased };
      canvas.scroll({ dx: next.x - moved.x, dy: next.y - moved.y });
      moved = next;
      if (progress < 1) frame = view.requestAnimationFrame(step);
    };
    frame = view.requestAnimationFrame(step);
    return () => view.cancelAnimationFrame(frame);
  }

  #press = (): void => {
    this.#pointerDown = true;
    this.#stopGlide();
  };

  #release = (): void => {
    this.#pointerDown = false;
    if (this.#pending) this.#schedule();
  };

  #schedule(): void {
    const view = this.#view;
    view.cancelAnimationFrame(this.#frame);
    this.#frame = view.requestAnimationFrame(() => {
      const selected = this.#pending;
      if (!selected || this.#pointerDown || this.#isDragging()) return;
      if (this.#canvas.getContainer().querySelector(".diagram-label-editor")) return;
      this.#pending = undefined;
      const { dx, dy } = SelectionVisibility.#panOutFromUnder(this.#canvas, selected, this.#panel);
      if (Math.abs(dx) >= 1 || Math.abs(dy) >= 1)
        this.#stopGlide = SelectionVisibility.#glide(this.#canvas, dx, dy, view);
    });
  }

  keepVisible(selected: readonly Element[]): void {
    // The new pan starts from where the canvas is: the rest of an earlier glide would add to it.
    this.forget();
    this.#pending = selected;
    if (!this.#pointerDown) this.#schedule();
  }

  forget(): void {
    this.#pending = undefined;
    this.#view.cancelAnimationFrame(this.#frame);
    this.#stopGlide();
  }

  destroy(): void {
    this.forget();
    this.#view.removeEventListener("pointerdown", this.#press, true);
    this.#view.removeEventListener("pointerup", this.#release, true);
    this.#view.removeEventListener("pointercancel", this.#release, true);
  }
}

export interface SelectionKeeper {
  /** A new selection shows in the panel: bring it out from under the panel once it settled. */
  keepVisible(selected: readonly Element[]): void;
  /** The panel closed: a pan for what it showed would move the canvas for nothing. */
  forget(): void;
  destroy(): void;
}
