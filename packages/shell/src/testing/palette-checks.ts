import { type PaletteColorEntry, type PaletteColorFacts } from "./palette-facts.js";
import { type CanvasStateFacts, type ShapeFacts } from "./diagram-facts.js";
import { GEOMETRY_TOLERANCE_PX, type Rectangle } from "./geometry.js";
import type { FirstElementPlacement } from "./empty-file-options.js";
import type { RelativeBox } from "./page-tools.js";
import { PaletteEntries } from "./checks.js";

/**
 * How far a dropped element may lie from the drop point on the screen: a notation that snaps its
 * elements to a raster moves them a few pixels.
 */
const DROP_TOLERANCE_PX = 16;

/**
 * The drop point and the new element in diagram coordinates, with the view's scale at the drop. A
 * modeler may move the view after the drop, to keep the new element clear of its inspector; the
 * element still lies where the pointer let go.
 */
interface DiagramDropFacts {
  drop: { x: number; y: number };
  added: RelativeBox;
  scale: number;
}

/**
 * The colours of the palette's entries.
 */
export class PaletteColors {
  readonly #facts: PaletteColorFacts;

  constructor(facts: PaletteColorFacts) {
    this.#facts = facts;
  }

  static #paletteEntryState(entry: PaletteColorEntry): string {
    if (entry.disabled) return "aria-disabled";
    if (entry.hovered) return entry.pressed ? "pressed and hovered" : "hovered";
    return entry.pressed ? "pressed" : "at rest";
  }

  /**
   * Guide §5.5 and §13.5: a tool entry and its icon (`currentColor`) show `--cd-ui-text` at rest and
   * while pressed, `--cd-ui-interaktion` while hovered and `--cd-ui-text-leise` while aria-disabled.
   * Notation previews keep their own colours and are exempt.
   */
  problems(): string[] {
    const facts = this.#facts;
    const problems: string[] = [];
    for (const entry of facts.entries) {
      if (!PaletteEntries.isTool(entry)) continue;
      const [role, value] = entry.disabled
        ? (["--cd-ui-text-leise", facts.roles.textLeise] as const)
        : entry.hovered
          ? (["--cd-ui-interaktion", facts.roles.interaktion] as const)
          : (["--cd-ui-text", facts.roles.text] as const);
      const state = PaletteColors.#paletteEntryState(entry);
      if (entry.color !== value) {
        problems.push(
          `palette: tool "${entry.action}" ${state} has color ${entry.color}, expected ${role} (${value}) (guide §5.5)`,
        );
      }
      if (entry.icon && entry.icon.color !== value) {
        const icon = entry.icon.kind === "svg" ? "<svg> icon" : "::before icon";
        problems.push(
          `palette: the ${icon} of tool "${entry.action}" ${state} has color ${entry.icon.color}, expected ${role} (${value}); a renderer rule overrides the skin (guide §5.5)`,
        );
      }
    }
    return problems;
  }
}

/**
 * The element Enter on a creating entry placed.
 */
export class CreatedElement {
  readonly #facts: CreateFacts;

  constructor(facts: CreateFacts) {
    this.#facts = facts;
  }

  static #round(value: number): number {
    return Math.round(value * 10) / 10;
  }

  /**
   * Guide §5.5: Enter on a creating entry places exactly one element in the centre of the free
   * rectangle, selects it and puts the focus on the canvas (its `<svg>` or the label editor).
   */
  problems(): string[] {
    const facts = this.#facts;
    const known = new Set(facts.before.map((shape) => shape.id));
    const added = facts.after.filter((shape) => !known.has(shape.id));
    const pressed = `Enter on palette entry "${facts.entry}"`;
    if (added.length === 0) {
      return [
        `create: ${pressed} added no element; Enter on a creating entry places it in the centre of the free rectangle (guide §5.5)`,
      ];
    }
    if (added.length > 1) {
      return [
        `create: ${pressed} added ${added.length} elements (${added.map((shape) => shape.id).join(", ")}), expected exactly one`,
      ];
    }
    const [shape] = added as [ShapeFacts];
    const problems: string[] = [];
    if (!shape.selected)
      problems.push(`create: the new element "${shape.id}" is not selected (guide §5.5)`);
    if (!facts.canvas.focusInCanvas) {
      problems.push(
        `create: after ${pressed} the focus is on ${facts.canvas.focused}, expected the canvas (its <svg> or the label editor, guide §5.5)`,
      );
    }
    const centre = {
      x: shape.box.left + shape.box.width / 2,
      y: shape.box.top + shape.box.height / 2,
    };
    const { free } = facts;
    const tolerance = GEOMETRY_TOLERANCE_PX + 1e-6;
    const inside =
      centre.x >= free.left - tolerance &&
      centre.x <= free.right + tolerance &&
      centre.y >= free.top - tolerance &&
      centre.y <= free.bottom + tolerance;
    if (!inside) {
      problems.push(
        `create: the new element "${shape.id}" is centred at (${CreatedElement.#round(centre.x)}, ${CreatedElement.#round(centre.y)})px, outside the free rectangle ${CreatedElement.#round(free.left)}–${CreatedElement.#round(free.right)} × ${CreatedElement.#round(free.top)}–${CreatedElement.#round(free.bottom)}px (guide §5.5, §5.9)`,
      );
    }
    if (facts.documentChanged === false) {
      problems.push(
        `create: ${pressed} placed "${shape.id}" but left documentState as it was; the host would not save it`,
      );
    }
    return problems;
  }
}

/**
 * The element a drag from the palette dropped.
 */
export class PaletteDrag {
  readonly #facts: PaletteDragFacts;

  constructor(facts: PaletteDragFacts) {
    this.#facts = facts;
  }

  static #round(value: number): number {
    return Math.round(value * 10) / 10;
  }

  static #liesUnder(point: { x: number; y: number }, box: RelativeBox, tolerance: number): boolean {
    return (
      point.x >= box.left - tolerance &&
      point.x <= box.left + box.width + tolerance &&
      point.y >= box.top - tolerance &&
      point.y <= box.top + box.height + tolerance
    );
  }

  static #span(box: RelativeBox): string {
    return `${PaletteDrag.#round(box.left)}–${PaletteDrag.#round(box.left + box.width)} × ${PaletteDrag.#round(box.top)}–${PaletteDrag.#round(box.top + box.height)}`;
  }

  /**
   * A drag from the palette onto the canvas creates one element where the pointer let go, or in the
   * free rectangle for a notation that lays it out in a slot, and the host sees it in the document.
   */
  problems(): string[] {
    const facts = this.#facts;
    const known = new Set(facts.before.map((shape) => shape.id));
    const added = facts.after.filter((shape) => !known.has(shape.id));
    const dropped = `dragging palette entry "${facts.entry}" to (${PaletteDrag.#round(facts.drop.x)}, ${PaletteDrag.#round(facts.drop.y)})px`;
    if (added.length === 0) return [`palette drag: ${dropped} added no element`];
    if (added.length > 1) {
      return [
        `palette drag: ${dropped} added ${added.length} elements (${added.map((shape) => shape.id).join(", ")}), expected exactly one`,
      ];
    }
    const [shape] = added as [ShapeFacts];
    const { free, diagram } = facts;
    const problems: string[] = [];
    if (facts.placement === "slot") {
      const { box } = shape;
      const centre = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
      const inFree =
        centre.x >= free.left &&
        centre.x <= free.right &&
        centre.y >= free.top &&
        centre.y <= free.bottom;
      if (!inFree) {
        problems.push(
          `palette drag: ${dropped} placed "${shape.id}" at ${PaletteDrag.#span(box)}px, outside the free rectangle ${PaletteDrag.#round(free.left)}–${PaletteDrag.#round(free.right)} × ${PaletteDrag.#round(free.top)}–${PaletteDrag.#round(free.bottom)}px`,
        );
      }
    } else if (
      diagram &&
      !PaletteDrag.#liesUnder(diagram.drop, diagram.added, DROP_TOLERANCE_PX / diagram.scale)
    ) {
      problems.push(
        `palette drag: ${dropped} placed "${shape.id}" at ${PaletteDrag.#span(diagram.added)} in diagram units, away from the drop point (${PaletteDrag.#round(diagram.drop.x)}, ${PaletteDrag.#round(diagram.drop.y)}); a dropped element lies under the pointer`,
      );
    }
    if (facts.documentChanged === false) {
      problems.push(
        `palette drag: ${dropped} drew "${shape.id}" but left documentState as it was; the host would not save it`,
      );
    }
    return problems;
  }
}

export interface CreateFacts {
  /** `data-action` of the entry the kit pressed Enter on. */
  entry: string;
  before: readonly ShapeFacts[];
  after: readonly ShapeFacts[];
  canvas: CanvasStateFacts;
  /** The free rectangle when Enter was pressed (guide §5.9). */
  free: Rectangle;
  /** Whether `documentState` changed with the new element; `undefined` without `documentState`. */
  documentChanged?: boolean | undefined;
}

export interface PaletteDragFacts {
  /** `data-action` of the entry the kit dragged. */
  entry: string;
  /** Where the pointer let go, relative to the root's padding box. */
  drop: { x: number; y: number };
  before: readonly ShapeFacts[];
  after: readonly ShapeFacts[];
  /** The free rectangle when the drag started (guide §5.9). */
  free: Rectangle;
  /** `ShellConformanceHarness.firstElement`: `"slot"` lays the element out in a slot of its own. */
  placement?: FirstElementPlacement | undefined;
  /** Read once exactly one element was added. */
  diagram?: DiagramDropFacts | undefined;
  /** Whether `documentState` changed with the drop; `undefined` without `documentState`. */
  documentChanged?: boolean | undefined;
}
