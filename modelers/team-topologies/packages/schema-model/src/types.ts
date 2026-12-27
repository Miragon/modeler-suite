/** The DOM-free types of a diagram, its canonical representation. */

/** MIME type used when dragging a team type from the palette onto the canvas. */
export const DND_MIME = "application/x-tt-team-type";

/** The four fundamental team types in Team Topologies. */
export type TeamType = "stream-aligned" | "enabling" | "complicated-subsystem" | "platform";

export const TEAM_TYPES: readonly TeamType[] = [
  "stream-aligned",
  "enabling",
  "complicated-subsystem",
  "platform",
] as const;

/** The three core team interaction modes in Team Topologies. */
export type InteractionMode = "collaboration" | "x-as-a-service" | "facilitating";

export const INTERACTION_MODES: readonly InteractionMode[] = [
  "collaboration",
  "x-as-a-service",
  "facilitating",
] as const;

/** Geometric size of a node in canvas units (px). Encodes cognitive load. */
export interface Size {
  readonly width: number;
  readonly height: number;
}

/** Position of a node on the canvas in canvas units (px). */
export interface Position {
  readonly x: number;
  readonly y: number;
}

/** A team node in the canonical document model. */
export interface TeamNode {
  readonly id: string;
  readonly type: TeamType;
  readonly label: string;
  readonly description?: string;
  readonly position: Position;
  readonly size: Size;
  readonly fill?: string;
  readonly stroke?: string;
}

/**
 * An interaction: as the notation has it, a placed shape over the boundary between the teams it
 * relates, not a line, so it has no source or target.
 */
export interface InteractionShape {
  readonly id: string;
  readonly mode: InteractionMode;
  readonly label?: string;
  readonly position: Position;
  readonly size: Size;
  readonly fill?: string;
  readonly stroke?: string;
}

/** A "flow of change" guide: a placed, resizable arrow that anchors the left-to-right flow. */
export interface FlowShape {
  readonly id: string;
  readonly label?: string;
  readonly position: Position;
  readonly size: Size;
}

/** A note beside the diagram, alone or attached by a dashed connector to one team, interaction or flow. */
export interface TextAnnotation {
  readonly id: string;
  readonly text: string;
  readonly position: Position;
  readonly size: Size;
  /** Id of the team, interaction or flow this annotation is attached to. */
  readonly attachedTo?: string;
}

/** Current document schema version. Bump + add a migration when shape changes. */
export const DOCUMENT_VERSION = 3 as const;

/** A complete diagram, as files, exported images and share links carry it. */
export interface TtDocument {
  readonly version: typeof DOCUMENT_VERSION;
  readonly title: string;
  readonly nodes: readonly TeamNode[];
  readonly interactions: readonly InteractionShape[];
  readonly flows: readonly FlowShape[];
  readonly annotations: readonly TextAnnotation[];
}
