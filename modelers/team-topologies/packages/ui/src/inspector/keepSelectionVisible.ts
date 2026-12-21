import { useEffect, useRef, type RefObject } from "react";
import type { Modeler } from "@miragon/team-topologies-renderer";
import type Canvas from "diagram-js/lib/core/Canvas";
import type Dragging from "diagram-js/lib/features/dragging/Dragging";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type { Connection, Element as DiagramElement } from "diagram-js/lib/model/Types";
import { getBBox } from "diagram-js/lib/util/Elements";
import type { Point } from "diagram-js/lib/util/Types";

// The glide aims at the shell's fit insets (guide §5.9): only as far as the panel, the pad would flip.
/** `--cd-shell-einpassen-seite`: from the container's sides and from the side panel. */
const FREE_AREA_SIDE = 24;
/** `--cd-shell-einpassen-oben-schmal`: up to 760px the palette takes the second row. */
const NARROW_FREE_AREA_TOP = 140;
/** Above the bottom sheet: the fit inset is its top edge plus 12. */
const SHEET_GAP = 12;
/**
 * The glide stops this far inside the free area: diagram-js places the pad with the zoom rounded to
 * three decimals, and a pad a fraction of a pixel past the edge would flip.
 */
const ROUNDING_SLACK = 1;
/** diagram-js places the context pad this many diagram units to the right of the element. */
const CONTEXT_PAD_MARGIN = 8;
const CONTEXT_PAD_FALLBACK_WIDTH = 40;
const LABEL_EDITOR_SELECTOR = "textarea.tt-label-editor";
const PAN_DURATION_MS = 250;

/** One element or the bounds of a multi-selection, in diagram units; the id names the target. */
export interface SelectionArea {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface ScreenBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Keeps the selected element and its context pad clear of the panel that edits it, once the pointer
 * is released, so a press that starts a drag never moves the canvas under the cursor.
 */
export function useKeepSelectionVisible(
  modeler: Modeler,
  element: SelectionArea | null,
  panelRef: RefObject<HTMLElement | null>,
) {
  const pointerDown = useRef(false);

  useEffect(() => {
    const press = () => (pointerDown.current = true);
    const release = () => (pointerDown.current = false);
    window.addEventListener("pointerdown", press, true);
    window.addEventListener("pointerup", release, true);
    window.addEventListener("pointercancel", release, true);
    return () => {
      window.removeEventListener("pointerdown", press, true);
      window.removeEventListener("pointerup", release, true);
      window.removeEventListener("pointercancel", release, true);
    };
  }, []);

  const elementId = element?.id;
  useEffect(() => {
    if (!element) return;
    let frame = 0;
    let stopGlide: () => void = () => undefined;
    let stopWaiting: () => void = () => undefined;

    const panIfCovered = () => {
      frame = requestAnimationFrame(() => {
        const panel = panelRef.current;
        if (!panel || modeler.get<Dragging>("dragging").context()) return;
        const canvas = modeler.get<Canvas>("canvas");
        // Any pan commits an open label editor, so the pan waits until typing is done.
        const labelEditor = canvas.getContainer().querySelector(LABEL_EDITOR_SELECTOR);
        if (labelEditor) {
          stopWaiting = SelectionGlide.whenRemoved(labelEditor, panIfCovered);
          return;
        }
        const selected = modeler.get<Selection>("selection").get();
        const glide = new SelectionGlide(canvas);
        const { dx, dy } = glide.panOutFromUnder(element, selected, panel);
        if (Math.abs(dx) >= 1 || Math.abs(dy) >= 1) stopGlide = glide.glide(dx, dy);
      });
    };
    const interrupt = () => stopGlide();

    if (pointerDown.current) window.addEventListener("pointerup", panIfCovered, { once: true });
    else panIfCovered();
    window.addEventListener("pointerdown", interrupt, true);
    window.addEventListener("wheel", interrupt, { capture: true, passive: true });

    return () => {
      cancelAnimationFrame(frame);
      stopGlide();
      stopWaiting();
      window.removeEventListener("pointerup", panIfCovered);
      window.removeEventListener("pointerdown", interrupt, true);
      window.removeEventListener("wheel", interrupt, true);
    };
    // oxlint-disable-next-line react/exhaustive-deps -- a new object of the same target must not pan again
  }, [modeler, elementId, panelRef]);
}

/** The canvas gliding a selection out from under the panel that edits it. */
export class SelectionGlide {
  readonly #canvas: Canvas;

  constructor(canvas: Canvas) {
    this.#canvas = canvas;
  }

  static areaOf(elements: DiagramElement[]): SelectionArea {
    return { id: elements.map((element) => element.id).join(" "), ...getBBox(elements) };
  }

  static #prefersReducedMotion(): boolean {
    try {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  }

  glide(dx: number, dy: number): () => void {
    const canvas = this.#canvas;
    if (SelectionGlide.#prefersReducedMotion()) {
      canvas.scroll({ dx, dy });
      return () => undefined;
    }
    const start = performance.now();
    let moved = { x: 0, y: 0 };
    let frame = 0;
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / PAN_DURATION_MS);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = { x: dx * eased, y: dy * eased };
      canvas.scroll({ dx: next.x - moved.x, dy: next.y - moved.y });
      moved = next;
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }

  /** When [start, end] can't fit inside [min, max], the start stays visible. */
  static shiftInto(start: number, end: number, min: number, max: number): number {
    if (end > max) return Math.max(max - end, min - start);
    if (start < min) return Math.min(min - start, max - end);
    return 0;
  }

  #graphicsBox(elements: DiagramElement[]): ScreenBox | undefined {
    const canvas = this.#canvas;
    let box: ScreenBox | undefined;
    for (const element of elements) {
      const graphics = canvas.getGraphics(element.id) as SVGElement | undefined;
      if (!graphics) continue;
      const { left, top, right, bottom } = graphics.getBoundingClientRect();
      box = box
        ? {
            left: Math.min(box.left, left),
            top: Math.min(box.top, top),
            right: Math.max(box.right, right),
            bottom: Math.max(box.bottom, bottom),
          }
        : { left, top, right, bottom };
    }
    return box;
  }

  /** The selection and its pad as `ContextPad#_getPosition` places it, a connection's at its end. */
  #selectionWithPad(area: SelectionArea, selected: DiagramElement[]): ScreenBox {
    const canvas = this.#canvas;
    const container = canvas.getContainer().getBoundingClientRect();
    const viewbox = canvas.viewbox();
    const scale = viewbox.scale;
    const toScreenX = (x: number) => container.left + (x - viewbox.x) * scale;
    const toScreenY = (y: number) => container.top + (y - viewbox.y) * scale;
    const pad = canvas.getContainer().querySelector<HTMLElement>(".djs-context-pad");
    const padWidth = pad?.offsetWidth || CONTEXT_PAD_FALLBACK_WIDTH;
    const padHeight = pad?.offsetHeight ?? 0;
    const gap = CONTEXT_PAD_MARGIN * scale;

    const box = this.#graphicsBox(selected) ?? {
      left: toScreenX(area.x),
      top: toScreenY(area.y),
      right: toScreenX(area.x + area.width),
      bottom: toScreenY(area.y + area.height),
    };
    const waypoints: Point[] | undefined =
      selected.length === 1 ? (selected[0] as Partial<Connection>).waypoints : undefined;
    const endPoint = waypoints?.at(-1);
    const padLeft = endPoint ? toScreenX(endPoint.x) + gap : box.right + gap;
    const padTop = endPoint ? toScreenY(endPoint.y) : box.top;
    return {
      left: Math.min(box.left, padLeft),
      top: Math.min(box.top, padTop),
      right: Math.max(box.right, padLeft + padWidth),
      bottom: Math.max(box.bottom, padTop + padHeight),
    };
  }

  /** Left of the side panel, or into the strip between the palette and the bottom sheet. */
  panOutFromUnder(area: SelectionArea, selected: DiagramElement[], panel: HTMLElement) {
    const container = this.#canvas.getContainer().getBoundingClientRect();
    const panelRect = SelectionGlide.#restingBox(panel);
    const { left, top, right, bottom } = this.#selectionWithPad(area, selected);
    const freeLeft = container.left + FREE_AREA_SIDE;

    const isBottomSheet = panelRect.width > container.width * 0.6;
    if (isBottomSheet) {
      const freeRight = container.right - FREE_AREA_SIDE;
      const freeTop = container.top + NARROW_FREE_AREA_TOP;
      const freeBottom = panelRect.top - SHEET_GAP;
      return {
        dx: SelectionGlide.shiftInto(
          left,
          right,
          freeLeft + ROUNDING_SLACK,
          freeRight - ROUNDING_SLACK,
        ),
        dy: SelectionGlide.shiftInto(
          top,
          bottom,
          freeTop + ROUNDING_SLACK,
          freeBottom - ROUNDING_SLACK,
        ),
      };
    }

    const freeRight = panelRect.left - FREE_AREA_SIDE;
    const reachesPanel =
      right > freeRight &&
      left < panelRect.right &&
      bottom > panelRect.top &&
      top < panelRect.bottom;
    if (!reachesPanel) return { dx: 0, dy: 0 };
    const dx = SelectionGlide.shiftInto(
      left,
      right,
      freeLeft + ROUNDING_SLACK,
      freeRight - ROUNDING_SLACK,
    );
    return { dx: Math.min(0, dx), dy: 0 };
  }

  /** The panel's box once its entrance animation, a translation (guide §5.11), has ended. */
  static #restingBox(panel: HTMLElement): DOMRect {
    const box = panel.getBoundingClientRect();
    const transform = getComputedStyle(panel).transform;
    if (!transform || transform === "none" || typeof DOMMatrixReadOnly === "undefined") return box;
    const { m41: translateX, m42: translateY } = new DOMMatrixReadOnly(transform);
    return new DOMRect(box.x - translateX, box.y - translateY, box.width, box.height);
  }

  static whenRemoved(node: Element, callback: () => void): () => void {
    const parent = node.parentNode;
    if (!parent) {
      callback();
      return () => undefined;
    }
    const observer = new MutationObserver(() => {
      if (node.isConnected) return;
      observer.disconnect();
      callback();
    });
    observer.observe(parent, { childList: true });
    return () => observer.disconnect();
  }
}
