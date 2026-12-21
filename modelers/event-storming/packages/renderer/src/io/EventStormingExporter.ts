import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type { Root } from "diagram-js/lib/model/Types";
import {
  validateBoard,
  CURRENT_SCHEMA_VERSION,
  type BoardConfig,
  type BoardEdge,
  type BoardElement,
  type EventStormingBoard,
  type NoteAlign,
} from "@miragon/event-storming-schema-model";
import {
  isEventStormingConnection,
  isEventStormingShape,
  type EventStormingShape,
} from "../model/index.js";
import { NoteBox } from "../draw/index.js";
import { ROOT_ID, type RootBusinessObject } from "./types.js";

/**
 * Builds an `EventStormingBoard` from the diagram-js properties; a position is the centre of the
 * pixel geometry, and `businessObject` is not read.
 */
export default class EventStormingExporter {
  static $inject = ["elementRegistry"];

  constructor(private readonly elementRegistry: ElementRegistry) {}

  export(): EventStormingBoard {
    // Through the registry: asking the canvas would create an implicit root before the first
    // import.
    const root = this.elementRegistry.get(ROOT_ID) as
      (Root & { businessObject?: RootBusinessObject }) | undefined;
    const meta = root?.businessObject;
    const config: BoardConfig = meta?.config ?? { title: "Untitled Board" };

    const elements: BoardElement[] = [];
    const edges: BoardEdge[] = [];

    for (const el of this.elementRegistry.getAll()) {
      if (el.id === ROOT_ID) continue;
      if (isEventStormingConnection(el)) {
        edges.push({
          id: el.id,
          edgeType: "arrow",
          from: el.source?.id ?? "",
          to: el.target?.id ?? "",
          ...(el.linkLabel ? { label: el.linkLabel } : {}),
        });
      } else if (isEventStormingShape(el)) {
        const built = this.buildElement(el);
        if (built) elements.push(built);
      }
    }

    const board: EventStormingBoard = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      config,
      elements,
      edges,
      ...(meta?.rawPassthrough ? { rawPassthrough: meta.rawPassthrough } : {}),
    };

    return validateBoard(board);
  }

  /** Builds a BoardElement from the DI properties; position = shape center. */
  private buildElement(el: EventStormingShape): BoardElement | undefined {
    if (el.eventStormingType === "drawing") {
      // Points are stored relative to the shape in px — convert back to absolute board px.
      const points = (el.drawingPoints ?? []).map((p) => ({ x: el.x + p.x, y: el.y + p.y }));
      if (points.length < 2) return undefined;
      return {
        id: el.id,
        elementType: "drawing",
        label: "",
        position: points[0]!,
        points,
        ...(el.closed ? { closed: true } : {}),
        ...(el.strokeStyle ? { strokeStyle: el.strokeStyle } : {}),
        ...(el.color ? { color: el.color } : {}),
      };
    }
    // `size` only for a box set by hand.
    const manualSize =
      el.eventStormingType === "note" && new NoteBox(el.eventStormingLabel).isManual(el)
        ? { width: el.width, height: el.height }
        : undefined;
    const align =
      el.eventStormingType === "note" ? EventStormingExporter.noteAlignOf(el) : undefined;
    return {
      id: el.id,
      elementType: el.eventStormingType,
      label: el.eventStormingLabel,
      position: { x: el.x + el.width / 2, y: el.y + el.height / 2 },
      ...(el.color ? { color: el.color } : {}),
      ...(manualSize ? { size: manualSize } : {}),
      ...(align ? { align } : {}),
      ...(el.host ? { attachedTo: el.host.id } : {}),
    };
  }

  /** The alignment as the model holds it: default axes are absent, also when written explicitly. */
  private static noteAlignOf(el: EventStormingShape): NoteAlign | undefined {
    const horizontal =
      el.alignHorizontal && el.alignHorizontal !== "left" ? el.alignHorizontal : undefined;
    const vertical = el.alignVertical && el.alignVertical !== "top" ? el.alignVertical : undefined;
    if (!horizontal && !vertical) return undefined;
    return { ...(horizontal ? { horizontal } : {}), ...(vertical ? { vertical } : {}) };
  }
}
