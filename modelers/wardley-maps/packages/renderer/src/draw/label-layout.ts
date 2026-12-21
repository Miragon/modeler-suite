import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type { LabelOffset } from "@miragon/wardley-schema-model";
import { ANCHOR_ICON_SIZE, COMPONENT_RADIUS } from "./styles.js";
import { isPipeline, type WardleyShape } from "../model/index.js";
import type EvolutionGrid from "./EvolutionGrid.js";

/**
 * Where the renderer puts component, anchor and evolve-target labels. Shared by the renderer and the
 * label-drag interaction so a dragged label lands exactly where the stored offset renders it.
 *
 * All positions are relative to the owning node's centre. An explicit OWM `label [dx, dy]` offset is
 * always relative to the canonical OWM slot (right of the circle, or centred above an anchor) — the
 * automatic placements below only apply while no offset is set, so imported OWM maps keep their look.
 */

const LABEL_GAP = 7;
/** Rough average advance of a 13px/500 label glyph; the renderer never measures text (jsdom). */
const LABEL_CHAR_WIDTH = 7.5;
/** Keeps the default label clear of the inertia bar (drawn right next to the circle). */
const INERTIA_LABEL_SHIFT = 6;
const LABEL_BASELINE_SHIFT = -4;
/** Second line (sourcing method) below a name label. */
export const LABEL_METHOD_LINE_SHIFT = 15;
/** Distance between the lines of a name that holds line breaks; the name editor follows it. */
export const LABEL_LINE_HEIGHT = 16;
const LABEL_OFFSET_LIMIT = 200;

type TextAnchor = "start" | "middle" | "end";

export interface LabelPlacement {
  x: number;
  y: number;
  anchor: TextAnchor;
}

/**
 * How the lines of a name that holds line breaks spread around the slot of a one-line name:
 * `centered` keeps the block's middle on the slot (names beside a circle or a symbol), `up` keeps
 * the last line on it (a name above an icon, a pipeline's top edge or an evolve arrow, which the
 * lines must stay clear of), `down` keeps the first line on it (a name below a pipeline's top edge).
 */
export type LineGrowth = "centered" | "up" | "down";

/** Where the renderer and the label drag put the labels of one shape. */
export class ShapeLabels {
  constructor(private readonly shape: WardleyShape) {}

  /** px from a component to its evolve target along the evolution axis (undefined without evolve). */
  movementDeltaX(grid: Pick<EvolutionGrid, "toCanvas">): number | undefined {
    const { movement, visibility, evolution } = this.shape;
    if (!movement) return undefined;
    const here = grid.toCanvas({ visibility, evolution });
    const there = grid.toCanvas({ visibility, evolution: movement.targetEvolution });
    return there.x - here.x;
  }

  /**
   * How the lines of the shape's own name grow, shared by the renderer and the name editor. A
   * pipeline's dashed top edge runs through the centre of its anchor component, whose name grows
   * upward as it does over an evolve arrow. The edge runs 11 px above the slot of a member's name:
   * upward, its lines would straddle the edge and run into the anchor component's name, so they
   * grow downward inside the box.
   */
  nameLineGrowth(elementRegistry: Pick<ElementRegistry, "find">): LineGrowth {
    const shape = this.shape;
    switch (shape.wardleyType) {
      case "anchor":
      case "pipeline":
        return "up";
      case "component":
        if (shape.pipelineId !== undefined) return "down";
        return shape.movement || ShapeLabels.#anchorsPipeline(shape, elementRegistry)
          ? "up"
          : "centered";
      default:
        return "centered";
    }
  }

  /**
   * @param movementDeltaX px from the component to its evolve target (undefined without an evolve).
   */
  componentPlacement(movementDeltaX: number | undefined): LabelPlacement {
    const shape = this.shape;
    const slot = ShapeLabels.componentLabelSlot();
    if (shape.labelOffset) {
      return {
        x: slot.x + shape.labelOffset.dx,
        y: slot.y + shape.labelOffset.dy,
        anchor: "start",
      };
    }
    if (movementDeltaX !== undefined && this.#isShortRightwardMovement(movementDeltaX)) {
      return { x: -slot.x, y: slot.y, anchor: "end" };
    }
    const inertiaShift = shape.decorators?.inertia ? INERTIA_LABEL_SHIFT : 0;
    return { x: slot.x + inertiaShift, y: slot.y, anchor: "start" };
  }

  anchorPlacement(): LabelPlacement {
    const slot = ShapeLabels.anchorLabelSlot();
    return {
      x: slot.x + (this.shape.labelOffset?.dx ?? 0),
      y: slot.y + (this.shape.labelOffset?.dy ?? 0),
      anchor: "middle",
    };
  }

  /**
   * A short rightward evolve would run the arrow, the target circle and the red target name into
   * the source name, so the source name moves to the left of its circle.
   */
  #isShortRightwardMovement(movementDeltaX: number): boolean {
    return (
      movementDeltaX > 0 &&
      movementDeltaX <
        ShapeLabels.#estimatedLabelWidth(this.shape.wardleyLabel) +
          2 * COMPONENT_RADIUS +
          2 * LABEL_GAP
    );
  }

  static #estimatedLabelWidth(text: string): number {
    return Math.max(...ShapeLabels.nameLines(text).map((line) => line.length)) * LABEL_CHAR_WIDTH;
  }

  static nameLines(text: string | undefined): string[] {
    return (text ?? "").split("\n");
  }

  static firstLineBaseline(slotY: number, lineCount: number, growth: LineGrowth): number {
    const extra = (lineCount - 1) * LABEL_LINE_HEIGHT;
    if (growth === "up") return slotY - extra;
    if (growth === "down") return slotY;
    return slotY - extra / 2;
  }

  static lastLineBaseline(slotY: number, lineCount: number, growth: LineGrowth): number {
    return (
      ShapeLabels.firstLineBaseline(slotY, lineCount, growth) + (lineCount - 1) * LABEL_LINE_HEIGHT
    );
  }

  static #anchorsPipeline(
    component: WardleyShape,
    elementRegistry: Pick<ElementRegistry, "find">,
  ): boolean {
    const pipeline = elementRegistry.find(
      (element) => isPipeline(element) && element.wardleyLabel === component.wardleyLabel,
    );
    return pipeline !== undefined;
  }

  /** The canonical OWM slot of a component name — the origin of its `label [dx, dy]`. */
  static componentLabelSlot(): { x: number; y: number } {
    return { x: COMPONENT_RADIUS + LABEL_GAP, y: LABEL_BASELINE_SHIFT };
  }

  /** The canonical OWM slot of the evolve target name — the origin of the evolve's `label [dx, dy]`. */
  static movementLabelSlot(movementDeltaX: number): { x: number; y: number } {
    return { x: movementDeltaX + COMPONENT_RADIUS + LABEL_GAP, y: LABEL_BASELINE_SHIFT };
  }

  /** A leftward evolve puts the target name on the far side, away from the arrow. */
  static movementLabelPlacement(
    labelOffset: LabelOffset | undefined,
    movementDeltaX: number,
  ): LabelPlacement {
    const slot = ShapeLabels.movementLabelSlot(movementDeltaX);
    if (labelOffset) {
      return { x: slot.x + labelOffset.dx, y: slot.y + labelOffset.dy, anchor: "start" };
    }
    if (movementDeltaX < 0) {
      return { x: movementDeltaX - COMPONENT_RADIUS - LABEL_GAP, y: slot.y, anchor: "end" };
    }
    return { x: slot.x, y: slot.y, anchor: "start" };
  }

  /** The canonical slot of an anchor name: centred above the person icon. */
  static anchorLabelSlot(): { x: number; y: number } {
    return { x: 0, y: -ANCHOR_ICON_SIZE / 2 + LABEL_BASELINE_SHIFT };
  }

  /** Integer px, clamped to ±LABEL_OFFSET_LIMIT; `undefined` when the label is back in its slot. */
  static normalizeLabelOffset(dx: number, dy: number): LabelOffset | undefined {
    const clamp = (value: number) =>
      Math.max(-LABEL_OFFSET_LIMIT, Math.min(LABEL_OFFSET_LIMIT, Math.round(value)));
    const offset = { dx: clamp(dx) || 0, dy: clamp(dy) || 0 };
    return offset.dx === 0 && offset.dy === 0 ? undefined : offset;
  }
}
