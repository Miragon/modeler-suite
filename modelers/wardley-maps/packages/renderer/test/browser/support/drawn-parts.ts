import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import { isWardleyShape, type WardleyShape } from "../../../src/model/di-types.js";

// The tea shop with an evolved kettle, and the drawn parts of a node the rendering, label drag and
// context pad tests measure on the canvas.

export const EVOLVED_TEA_SHOP = `title Tea Shop
component Cup of Tea [0.79, 0.61]
component Hot Water [0.52, 0.8]
component Kettle [0.43, 0.35]
component Power [0.1, 0.71] (outsource)
anchor Business [0.95, 0.63]
evolve Kettle 0.62
Business -> Cup of Tea
Cup of Tea -> Hot Water
Hot Water -> Kettle
Kettle -> Power`;

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export function box(element: Element): Box {
  const rect = element.getBoundingClientRect();
  return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
}

export function intersects(a: Box, b: Box): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

export function findByLabel(registry: ElementRegistry, label: string): WardleyShape {
  const shape = registry.find((el) => isWardleyShape(el) && el.wardleyLabel === label) as
    WardleyShape | undefined;
  if (!shape) throw new Error(`shape not found: ${label}`);
  return shape;
}

/** The name, the ring and the evolve movement of the node with this label. */
export function partsOf(registry: ElementRegistry, label: string) {
  const graphics = registry.getGraphics(findByLabel(registry, label)) as SVGGElement;
  const movement = graphics.querySelector(".wardley-movement");
  return {
    name: graphics.querySelector(".djs-visual > .wardley-name-label")!,
    ring: graphics.querySelector(".djs-visual > circle")!,
    movement,
    target: movement?.querySelector(".wardley-evolve-handle") ?? null,
    targetLabel: movement?.querySelector(".wardley-movement-label") ?? null,
  };
}
