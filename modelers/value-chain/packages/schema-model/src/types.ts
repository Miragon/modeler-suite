/** The persisted JSON of a value chain document (ARIS "Wertschöpfungskettendiagramm"). */

/** Absolute canvas coordinates of a shape's top-left corner. */
export interface Bounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

export type ElementType = "step" | "orgUnit";

/** A value chain step ("Wertschöpfungskette"), drawn as a chevron. */
export interface StepElement {
  readonly id: string;
  readonly elementType: "step";
  readonly name: string;
  readonly bounds: Bounds;
  /** Optional fill colour (CSS colour); the label turns black or white, whichever contrasts more. */
  readonly color?: string;
  /** Opaque reference to a more detailed model (drill-down), unused by the editor UI. */
  readonly link?: string;
}

/** An organizational unit ("Organisationseinheit"), rendered as an ellipse. */
export interface OrgUnitElement {
  readonly id: string;
  readonly elementType: "orgUnit";
  readonly name: string;
  readonly bounds: Bounds;
  /** Optional fill colour (CSS colour); the label turns black or white, whichever contrasts more. */
  readonly color?: string;
}

export type DiagramElement = StepElement | OrgUnitElement;

export type ConnectionType = "sequence" | "hierarchy" | "assignment";

/**
 * A relation: `sequence` ("ist Vorgänger von") and `hierarchy` ("ist prozessorientiert
 * übergeordnet") between steps, `assignment` between an organizational unit and a step, in either direction.
 */
export interface ChainConnection {
  readonly id: string;
  readonly connectionType: ConnectionType;
  readonly source: string;
  readonly target: string;
  readonly waypoints: readonly Point[];
}

export interface DocumentMeta {
  readonly name: string;
}

export interface ValueChainDocument {
  readonly schemaVersion: number;
  readonly meta: DocumentMeta;
  readonly elements: readonly DiagramElement[];
  readonly connections: readonly ChainConnection[];
}

/** Default geometry of a newly created step (top-level and sub-steps alike). */
export const DEFAULT_STEP_SIZE = { width: 160, height: 60 } as const;

/** Default geometry of a newly created organizational unit. */
export const DEFAULT_ORG_UNIT_SIZE = { width: 130, height: 60 } as const;

/** Minimum size an element can be resized to. */
export const MIN_STEP_SIZE = { width: 80, height: 40 } as const;
