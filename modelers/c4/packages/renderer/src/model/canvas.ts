import type { ElementId } from "@miragon/c4-schema-model";

/** The id of the canvas root. Element ids never take it: identifiers cannot contain `:`. */
export const ROOT_ID = "c4:root";

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

const BOUNDARY_PREFIX = "boundary:";
const RELATIONSHIP_PREFIX = "rel:";

/** Identifiers cannot contain `:`, so the three kinds of canvas ids never collide (SPEC 1.5). */
export function boundaryCanvasId(id: ElementId): string {
  return `${BOUNDARY_PREFIX}${id}`;
}

export function relationshipCanvasId(canvasKey: string): string {
  return `${RELATIONSHIP_PREFIX}${canvasKey}`;
}

/** The source of a running connect, outlined like a selection (guide §10.4). */
export const CONNECT_SOURCE_MARKER = "c4-connect-source";
