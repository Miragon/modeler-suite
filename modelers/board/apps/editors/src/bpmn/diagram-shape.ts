/**
 * The elements of a BPMN diagram as `collaborative-bpmn.ts` reads them off bpmn-js.
 */
import type { ElementBounds } from "@miragon/modeler-api";

interface Point {
  x: number;
  y: number;
}

export interface DiagramElement {
  id: string;
  parent?: DiagramElement | undefined;
  children?: DiagramElement[] | undefined;
  labelTarget?: DiagramElement | undefined;
  businessObject?: { name?: unknown } | undefined;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  waypoints?: Point[] | undefined;
}

/**
 * An element of a diagram as a person addresses it, and its box.
 */
export class DiagramShape {
  constructor(private readonly element: DiagramElement) {}

  /** an element a person addresses: no root of a plane, no label of another element */
  isAddressable(): boolean {
    const { element } = this;
    return element.parent !== undefined && element.labelTarget === undefined;
  }

  box(): ElementBounds | undefined {
    const { x, y, width, height, waypoints } = this.element;
    if (waypoints && waypoints.length > 0) {
      const xs = waypoints.map((point) => point.x);
      const ys = waypoints.map((point) => point.y);
      const left = Math.min(...xs);
      const top = Math.min(...ys);
      return { x: left, y: top, width: Math.max(...xs) - left, height: Math.max(...ys) - top };
    }
    if ([x, y, width, height].every((value) => typeof value === "number")) {
      return { x: x!, y: y!, width: width!, height: height! };
    }
    return undefined;
  }

  static unionOf(boxes: ElementBounds[]): ElementBounds | undefined {
    if (boxes.length === 0) return undefined;
    const left = Math.min(...boxes.map((box) => box.x));
    const top = Math.min(...boxes.map((box) => box.y));
    const right = Math.max(...boxes.map((box) => box.x + box.width));
    const bottom = Math.max(...boxes.map((box) => box.y + box.height));
    return { x: left, y: top, width: right - left, height: bottom - top };
  }

  descendants(): DiagramElement[] {
    const root = this.element;
    const found: DiagramElement[] = [];
    const visit = (element: DiagramElement): void => {
      for (const child of element.children ?? []) {
        found.push(child);
        visit(child);
      }
    };
    visit(root);
    return found;
  }
}
