import type ElementFactory from "diagram-js/lib/core/ElementFactory";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type {
  BoardEdge,
  BoardElement,
  DrawingElement,
  NoteElement,
} from "@miragon/event-storming-schema-model";
import { STICKY_STYLES, NoteBox } from "../draw/index.js";
import {
  isStickyKind,
  type EventStormingConnection,
  type EventStormingShape,
  type EventStormingShapeType,
} from "../model/index.js";
import { randomIdSuffix } from "@miragon/modeler-diagram-js";

// The parser's id prefixes: a sticky's id shows in the `.storm` text, so no `shape_N` ids.
const ID_PREFIXES: Readonly<Record<EventStormingShapeType, string>> = {
  event: "event",
  command: "cmd",
  actor: "actor",
  aggregate: "agg",
  policy: "policy",
  readmodel: "read",
  external: "ext",
  hotspot: "hot",
  note: "note",
  drawing: "draw",
};

/**
 * Creates diagram-js elements from the model; a model position is the centre, diagram-js's the top
 * left.
 */
export default class EventStormingElementFactory {
  static $inject = ["elementFactory", "elementRegistry"];

  constructor(
    private readonly elementFactory: ElementFactory,
    private readonly elementRegistry: ElementRegistry,
  ) {}

  /**
   * `base`, else `base 2`, `base 3`, …: shared labels are legal, the numbering only reads better.
   */
  uniqueLabel(base: string): string {
    const taken = new Set<string>();
    for (const el of this.elementRegistry.getAll()) {
      const lbl = (el as { eventStormingLabel?: unknown }).eventStormingLabel;
      if (typeof lbl === "string") taken.add(lbl);
    }
    if (!taken.has(base)) return base;
    let i = 2;
    while (taken.has(`${base} ${i}`)) i++;
    return `${base} ${i}`;
  }

  /**
   * A random id `<prefix>_<8 chars>` (`event_k3x9q2ab`), so two peers that add stickies at once do
   * not collide. Checked against the registry and `reserved`, the ids of the same batch not placed
   * yet.
   */
  allocateId(type: EventStormingShapeType, reserved?: ReadonlySet<string>): string {
    const prefix = ID_PREFIXES[type];
    for (;;) {
      const id = `${prefix}_${randomIdSuffix()}`;
      if (!this.elementRegistry.get(id) && !reserved?.has(id)) return id;
    }
  }

  /** Builds a fixed-size sticky from a schema element (position = center). */
  createSticky(el: BoardElement): EventStormingShape {
    if (!isStickyKind(el.elementType)) {
      throw new Error(`not a sticky kind: ${el.elementType}`);
    }
    const { width, height } = STICKY_STYLES[el.elementType];
    const shape = this.elementFactory.createShape({
      id: el.id,
      x: el.position.x - width / 2,
      y: el.position.y - height / 2,
      width,
      height,
      eventStormingType: el.elementType,
      eventStormingLabel: el.label,
      businessObject: el,
      ...(el.color ? { color: el.color } : {}),
    });
    return shape as unknown as EventStormingShape;
  }

  createNote(el: NoteElement): EventStormingShape {
    // A note's box follows its text, unless its size was set by hand.
    const { width, height } = el.size ?? new NoteBox(el.label).metrics();
    // Alignment DI props stay canonical: default axes (left/top) are absent, mirroring the
    // model's canonical form — so the exporter emits `align` only for real deviations.
    const horizontal = el.align?.horizontal;
    const vertical = el.align?.vertical;
    const shape = this.elementFactory.createShape({
      id: el.id,
      x: el.position.x - width / 2,
      y: el.position.y - height / 2,
      width,
      height,
      eventStormingType: "note",
      eventStormingLabel: el.label,
      businessObject: el,
      ...(el.color ? { color: el.color } : {}),
      ...(horizontal && horizontal !== "left" ? { alignHorizontal: horizontal } : {}),
      ...(vertical && vertical !== "top" ? { alignVertical: vertical } : {}),
    });
    return shape as unknown as EventStormingShape;
  }

  createDrawing(el: DrawingElement): EventStormingShape {
    return this.drawingFromCanvasPoints([...el.points], {
      id: el.id,
      ...(el.closed ? { closed: true } : {}),
      ...(el.strokeStyle ? { strokeStyle: el.strokeStyle } : {}),
      ...(el.color ? { color: el.color } : {}),
      businessObject: el,
    });
  }

  /** Builds a drawing shape from ABSOLUTE canvas points (bbox shape + relative points). */
  drawingFromCanvasPoints(
    canvasPoints: ReadonlyArray<{ x: number; y: number }>,
    extra: {
      id?: string;
      closed?: boolean;
      strokeStyle?: DrawingElement["strokeStyle"];
      color?: string;
      businessObject?: DrawingElement;
    } = {},
  ): EventStormingShape {
    const xs = canvasPoints.map((p) => p.x);
    const ys = canvasPoints.map((p) => p.y);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    const width = Math.max(Math.max(...xs) - x, 4);
    const height = Math.max(Math.max(...ys) - y, 4);
    const shape = this.elementFactory.createShape({
      id: extra.id ?? this.allocateId("drawing"),
      x,
      y,
      width,
      height,
      eventStormingType: "drawing",
      eventStormingLabel: "",
      drawingPoints: canvasPoints.map((p) => ({ x: p.x - x, y: p.y - y })),
      ...(extra.closed ? { closed: true } : {}),
      ...(extra.strokeStyle ? { strokeStyle: extra.strokeStyle } : {}),
      ...(extra.color ? { color: extra.color } : {}),
      ...(extra.businessObject ? { businessObject: extra.businessObject } : {}),
    });
    return shape as unknown as EventStormingShape;
  }

  /** Palette/keyboard create: sized per kind, position comes from the drop point. */
  createNew(type: EventStormingShapeType, rawLabel: string): EventStormingShape {
    // Numbered default labels ("Domain Event 2") are pure UX — see uniqueLabel.
    const label = this.uniqueLabel(rawLabel);
    const { width, height } = isStickyKind(type)
      ? STICKY_STYLES[type]
      : new NoteBox(label).metrics();
    const shape = this.elementFactory.createShape({
      id: this.allocateId(type),
      width,
      height,
      eventStormingType: type,
      eventStormingLabel: label,
    });
    return shape as unknown as EventStormingShape;
  }

  /**
   * The blank sticky of an append, whose kind is chosen after placing: an `event` with an empty
   * label, drawn blank while `provisional`.
   */
  createProvisional(): EventStormingShape {
    const { width, height } = STICKY_STYLES.event;
    const shape = this.elementFactory.createShape({
      id: this.allocateId("event"),
      width,
      height,
      eventStormingType: "event",
      eventStormingLabel: "",
      provisional: true,
    });
    return shape as unknown as EventStormingShape;
  }

  createArrow(
    edge: BoardEdge,
    source: EventStormingShape,
    target: EventStormingShape,
  ): EventStormingConnection {
    const conn = this.elementFactory.createConnection({
      id: edge.id,
      source,
      target,
      waypoints: [
        EventStormingElementFactory.centerOf(source),
        EventStormingElementFactory.centerOf(target),
      ],
      eventStormingType: "arrow",
      ...(edge.label ? { linkLabel: edge.label } : {}),
      businessObject: edge,
    });
    return conn as unknown as EventStormingConnection;
  }

  private static centerOf(shape: EventStormingShape): { x: number; y: number } {
    return { x: shape.x + shape.width / 2, y: shape.y + shape.height / 2 };
  }
}
