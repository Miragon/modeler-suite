/**
 * The Event Storming metamodel, read-only: the format a board is serialized in. While editing,
 * the diagram-js properties of the renderer hold the board, and `exportMap()` builds one from them.
 * Coordinates are unbounded board pixels; an element's `position` is its centre.
 */

/** Position in board pixels. Unbounded — the canvas is free. */
export interface Coordinate {
  readonly x: number;
  readonly y: number;
}

export type ElementType =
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

export interface BoardElementBase {
  readonly id: string;
  readonly elementType: ElementType;
  readonly label: string;
  /** Element CENTER in board pixels. */
  readonly position: Coordinate;
  /** A colour that replaces the kind's (a CSS colour); the DSL's `(color …)`. */
  readonly color?: string;
}

/** Orange sticky: something that happened in the domain, past tense. */
export interface DomainEventElement extends BoardElementBase {
  readonly elementType: "event";
}

/** Blue sticky: an intent/action that triggers a domain event. */
export interface CommandElement extends BoardElementBase {
  readonly elementType: "command";
}

/** Small yellow sticky: the person issuing commands. */
export interface ActorElement extends BoardElementBase {
  readonly elementType: "actor";
  /**
   * The host sticky (one of `HOST_STICKY_KINDS`) this sticky is pinned to and moves with; its
   * `position` stays its own. The DSL's `(on <Host Name>)`.
   */
  readonly attachedTo?: string;
}

/** Large yellow sticky: the consistency boundary that handles commands and emits events. */
export interface AggregateElement extends BoardElementBase {
  readonly elementType: "aggregate";
}

/** Lilac sticky: reactive logic — "whenever X happens, do Y". */
export interface PolicyElement extends BoardElementBase {
  readonly elementType: "policy";
}

/** Green sticky: information a user looks at to make a decision. */
export interface ReadModelElement extends BoardElementBase {
  readonly elementType: "readmodel";
}

/** Pink sticky: a third-party system outside the team's control. */
export interface ExternalSystemElement extends BoardElementBase {
  readonly elementType: "external";
}

/** Red sticky: an open question, conflict or risk spotted during the workshop. */
export interface HotspotElement extends BoardElementBase {
  readonly elementType: "hotspot";
  /** Pinning: id of the host sticky this sticky is attached to (see ActorElement.attachedTo). */
  readonly attachedTo?: string;
}

export type NoteAlignHorizontal = "left" | "center" | "right";

export type NoteAlignVertical = "top" | "middle" | "bottom";

/** Per-note text alignment. An absent axis means the default: left / top. */
export interface NoteAlign {
  readonly horizontal?: NoteAlignHorizontal;
  readonly vertical?: NoteAlignVertical;
}

/** Free-text note; auto-sizes to its text unless a manual `size` is set. */
export interface NoteElement extends BoardElementBase {
  readonly elementType: "note";
  /**
   * A size set by hand; absent, the renderer sizes the note to its text. The DSL's `(size
   * <w>x<h>)`.
   */
  readonly size?: { readonly width: number; readonly height: number };
  /**
   * The text alignment; an absent axis is left or top. The DSL's `(align <horizontal> <vertical>)`.
   */
  readonly align?: NoteAlign;
  /** Pinning: id of the host sticky this note is attached to (see ActorElement.attachedTo). */
  readonly attachedTo?: string;
}

export type DrawingStrokeStyle = "solid" | "dashed" | "dotted";

/** A freeform line or polygon; `position` is its first point, `points` absolute board pixels. */
export interface DrawingElement extends BoardElementBase {
  readonly elementType: "drawing";
  readonly points: readonly Coordinate[];
  /** true = closed polygon, false/absent = open polyline. */
  readonly closed?: boolean;
  readonly strokeStyle?: DrawingStrokeStyle;
}

export type BoardElement =
  | DomainEventElement
  | CommandElement
  | ActorElement
  | AggregateElement
  | PolicyElement
  | ReadModelElement
  | ExternalSystemElement
  | HotspotElement
  | NoteElement
  | DrawingElement;

/** The single edge kind: a directed arrow between two stickies. */
export interface Arrow {
  readonly id: string;
  readonly edgeType: "arrow";
  /** BoardElement.id of the source sticky. */
  readonly from: string;
  /** BoardElement.id of the target sticky. */
  readonly to: string;
  /** Annotation text after `;`, e.g. `Order Placed -> Ship Order; async`. */
  readonly label?: string;
}

export type BoardEdge = Arrow;

/**
 * The workshop level: big picture, process or design. It filters the sticky kinds the palette
 * offers; elements of every kind stay valid on every level.
 */
export type BoardLevel = "big-picture" | "process" | "design";

export interface BoardConfig {
  readonly title: string;
  readonly style?: "classic" | "dark";
  /** Workshop level; absent means `design` (everything available). */
  readonly level?: BoardLevel;
}

/** Root object. Domain and layout are separated logically (not physically). */
export interface EventStormingBoard {
  readonly schemaVersion: number;
  readonly config: BoardConfig;
  readonly elements: readonly BoardElement[];
  readonly edges: readonly BoardEdge[];
  /** Preserve unknown/future DSL lines losslessly (round-trip fidelity). */
  readonly rawPassthrough?: readonly string[];
}
