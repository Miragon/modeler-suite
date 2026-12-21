import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type { Shape } from "diagram-js/lib/model/Types";
import type { CollaborativeContextMapsModeler } from "@miragon/context-maps-renderer";

// The harness fields the contract kit's gesture cases read (`startGesture`, `armTool`,
// `exportImage`), driven on the conference planner the way a user's pointer does.

/** Free canvas of the conference planner, away from every context and relationship. */
const FREE_SPOT = Object.freeze({ x: 150, y: 600 });
export const MOVED_CONTEXT = "ctx_cfp";

export type GestureKind = "move" | "create" | "createOffCanvas";
export const GESTURE_KINDS: readonly GestureKind[] = ["move", "create", "createOffCanvas"];

export interface HeldGesture {
  /** Releases the pointer, or clicks where the preview is. */
  drop(): void;
  /** Escape. */
  cancel(): void;
}

export interface ClientPoint {
  clientX: number;
  clientY: number;
}

function shifted(point: ClientPoint, right: number, down: number): ClientPoint {
  return { clientX: point.clientX + right, clientY: point.clientY + down };
}

function centreOfBox(element: Element): ClientPoint {
  const box = element.getBoundingClientRect();
  return { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 };
}

function pointer(
  target: EventTarget,
  type: string,
  at: ClientPoint,
  init: MouseEventInit = {},
): void {
  target.dispatchEvent(
    new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...at, ...init }),
  );
}

function pressEscape(): void {
  document.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape", bubbles: true }));
}

/** A user on the canvas of one modeler: its services, its pointer and the kit's harness fields. */
export class CanvasUser {
  private constructor(private readonly modeler: CollaborativeContextMapsModeler) {}

  static of(modeler: CollaborativeContextMapsModeler): CanvasUser {
    return new CanvasUser(modeler);
  }

  service<T>(name: string): T {
    return this.modeler.diagram.get<T>(name);
  }

  canvasContainer(): HTMLElement {
    return this.service<Canvas>("canvas").getContainer();
  }

  clientPoint(point: { x: number; y: number }): ClientPoint {
    const canvas = this.service<Canvas>("canvas");
    const viewbox = canvas.viewbox();
    const box = canvas.getContainer().getBoundingClientRect();
    return {
      clientX: box.left + (point.x - viewbox.x) * viewbox.scale,
      clientY: box.top + (point.y - viewbox.y) * viewbox.scale,
    };
  }

  canvasSvg(): SVGSVGElement {
    return this.canvasContainer().querySelector(":scope > svg")!;
  }

  hoverCanvasAt(at: ClientPoint): void {
    pointer(document, "mousemove", at);
    pointer(this.canvasSvg(), "mouseover", at);
    pointer(document, "mousemove", at);
  }

  paletteEntry(action: string): HTMLElement {
    const entry = this.canvasContainer().querySelector<HTMLElement>(
      `.djs-palette [data-action="${action}"]`,
    );
    if (!entry) throw new Error(`the palette has no "${action}" entry`);
    return entry;
  }

  /** The harness field `startGesture`: a gesture held on `canonicalTexts[0]` the way a user holds it. */
  startGesture(kind: GestureKind): HeldGesture {
    if (kind === "move") return this.#startMove();
    if (kind === "create") return this.#startCreate();
    const entry = this.paletteEntry("context.supporting");
    const onPalette = centreOfBox(entry);
    pointer(entry, "click", onPalette, { detail: 1 });
    pointer(document, "mousemove", shifted(onPalette, 3, 2));
    return {
      drop: () => {
        const target = this.clientPoint(FREE_SPOT);
        this.hoverCanvasAt(target);
        pointer(this.canvasSvg(), "mousedown", target);
        pointer(document, "mouseup", target);
      },
      cancel: pressEscape,
    };
  }

  /** The harness field `armTool`: the palette's lasso, armed and waiting for its next press. */
  armTool(): void {
    const entry = this.paletteEntry("lasso-tool");
    pointer(entry, "click", centreOfBox(entry), { detail: 1 });
    this.hoverCanvasAt(this.clientPoint(FREE_SPOT));
  }

  /** The harness field `exportImage`: the SVG export, as a host saves it. */
  exportImage(): string {
    return this.modeler.diagram.saveSVG().svg;
  }

  #startMove(): HeldGesture {
    const registry = this.service<ElementRegistry>("elementRegistry");
    const element = registry.get(MOVED_CONTEXT) as Shape;
    const start = this.clientPoint({
      x: element.x + element.width / 2,
      y: element.y + element.height / 2,
    });
    const hit = registry.getGraphics(MOVED_CONTEXT).querySelector(".djs-hit")!;
    pointer(hit, "mousedown", start);
    pointer(document, "mousemove", shifted(start, 20, 10));
    const held = shifted(start, 40, 20);
    this.hoverCanvasAt(held);
    return {
      drop: () => {
        pointer(document, "mousemove", shifted(held, 10, 0));
        pointer(document, "mouseup", shifted(held, 10, 0));
      },
      cancel: pressEscape,
    };
  }

  #startCreate(): HeldGesture {
    const entry = this.paletteEntry("context.core");
    entry.dispatchEvent(
      new DragEvent("dragstart", { bubbles: true, cancelable: true, ...centreOfBox(entry) }),
    );
    const held = this.clientPoint(FREE_SPOT);
    this.hoverCanvasAt(held);
    return {
      drop: () => {
        pointer(document, "mousemove", shifted(held, 5, 0));
        pointer(document, "mouseup", shifted(held, 5, 0));
      },
      cancel: pressEscape,
    };
  }
}
