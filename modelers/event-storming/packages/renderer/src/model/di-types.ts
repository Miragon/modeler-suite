import type { Shape, Connection } from "diagram-js/lib/model/Types";
import {
  ATTACHABLE_STICKY_KINDS,
  HOST_STICKY_KINDS,
  STICKY_ELEMENT_TYPES,
  type BoardEdge,
  type BoardElement,
  type DrawingStrokeStyle,
  type NoteAlignHorizontal,
  type NoteAlignVertical,
  type StickyElementType,
} from "@miragon/event-storming-schema-model";

// The diagram-js model with Event Storming's properties: the pixel geometry is the one position
// while editing, every editable field a flat property, `businessObject` the model element it came
// from.

/** ID of the diagram-js root element of the Event Storming board. */
export const ROOT_ID = "event-storming-root";

export type EventStormingShapeType =
  | "event"
  | "command"
  | "actor"
  | "aggregate"
  | "policy"
  | "readmodel"
  | "external"
  | "hotspot"
  | "note"
  | "drawing";

export type EventStormingConnectionType = "arrow";

export interface EventStormingShape extends Shape {
  eventStormingType: EventStormingShapeType;
  /** Display text (separate from diagram-js `label`, which references a label element). */
  eventStormingLabel: string;
  /** drawing only: points in px RELATIVE to the shape's x/y (moving the shape moves them all). */
  drawingPoints?: Array<{ x: number; y: number }>;
  /** drawing only: closed polygon vs. open polyline. */
  closed?: boolean;
  /** drawing only. */
  strokeStyle?: DrawingStrokeStyle;
  /** Optional color override (CSS color/hex from the swatch palette) — any element type. */
  color?: string;
  /** note only: horizontal text alignment, mirrored from `NoteElement.align` — absent = 'left'. */
  alignHorizontal?: NoteAlignHorizontal;
  /** note only: vertical text-block anchoring, mirrored from `NoteElement.align` — absent = 'top'. */
  alignVertical?: NoteAlignVertical;
  /**
   * A blank append sticky awaiting its kind; renderer only, never exported, cleared by the retype.
   */
  provisional?: boolean;
  businessObject?: BoardElement;
}

export interface EventStormingConnection extends Connection {
  eventStormingType: EventStormingConnectionType;
  /** Arrow annotation text after `;` (e.g. "async"). */
  linkLabel?: string;
  businessObject?: BoardEdge;
}

/** The fields of a diagram-js element that tell an Event Storming shape from a connection. */
class ElementFields {
  readonly #fields: Readonly<Record<string, unknown>> | undefined;

  constructor(el: unknown) {
    this.#fields =
      typeof el === "object" && el !== null ? (el as Record<string, unknown>) : undefined;
  }

  hasEventStormingType(): boolean {
    return typeof this.#fields?.["eventStormingType"] === "string";
  }

  hasWaypoints(): boolean {
    return this.#fields !== undefined && "waypoints" in this.#fields;
  }
}

/** Shapes and connections both carry `eventStormingType` — only connections have waypoints. */
export function isEventStormingShape(el: unknown): el is EventStormingShape {
  const fields = new ElementFields(el);
  return fields.hasEventStormingType() && !fields.hasWaypoints();
}

export function isEventStormingConnection(el: unknown): el is EventStormingConnection {
  const fields = new ElementFields(el);
  return fields.hasEventStormingType() && fields.hasWaypoints();
}

/** The eight sticky kinds — connectable, retypeable, always fixed-size (not note/drawing). */
export const STICKY_KINDS = STICKY_ELEMENT_TYPES;

export type StickyKind = StickyElementType;

export function isStickyKind(type: string): type is StickyKind {
  return (STICKY_KINDS as readonly string[]).includes(type);
}

export function isSticky(el: unknown): el is EventStormingShape {
  return isEventStormingShape(el) && isStickyKind(el.eventStormingType);
}

/** Pinnable kinds (actor/hotspot/note): can be dropped onto a host sticky and then move with it. */
export function isAttachableKind(type: string): boolean {
  return (ATTACHABLE_STICKY_KINDS as readonly string[]).includes(type);
}

/** Host kinds: can carry pinned attachers. Disjoint from the attachable kinds — no chains. */
export function isHostKind(type: string): boolean {
  return (HOST_STICKY_KINDS as readonly string[]).includes(type);
}

export function isAttachableSticky(el: unknown): el is EventStormingShape {
  return isEventStormingShape(el) && isAttachableKind(el.eventStormingType);
}

export function isHostSticky(el: unknown): el is EventStormingShape {
  return isEventStormingShape(el) && isHostKind(el.eventStormingType);
}

/** The shapes of one type on the canvas. */
class ShapesOfType {
  readonly #type: EventStormingShapeType;

  constructor(type: EventStormingShapeType) {
    this.#type = type;
  }

  is(el: unknown): el is EventStormingShape {
    return isEventStormingShape(el) && el.eventStormingType === this.#type;
  }
}

/** The freeform drawings on the canvas. */
export const DRAWING_SHAPES = new ShapesOfType("drawing");

/** The free-text notes on the canvas. */
export const NOTE_SHAPES = new ShapesOfType("note");
