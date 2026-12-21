import type { Connection, Shape } from "diagram-js/lib/model/Types";
import type {
  DownstreamRole,
  RelationshipPattern,
  SubdomainType,
  UpstreamRole,
} from "@miragon/context-maps-schema-model";

export interface CmContext extends Shape {
  cmKind: "context";
  subdomainType?: SubdomainType;
  /** Display name (separate from diagram-js `label`). */
  cmLabel?: string;
  team?: string;
  description?: string;
  fill?: string;
  stroke?: string;
  /** Keys of the document's context this version does not know, written back on export. */
  cmForeign?: Record<string, unknown>;
}

export interface CmRelationship extends Connection {
  cmKind: "relationship";
  pattern: RelationshipPattern;
  upstreamRoles?: UpstreamRole[];
  downstreamRoles?: DownstreamRole[];
  cmLabel?: string;
  description?: string;
  implementationTechnology?: string;
  /** Keys of the document's relationship this version does not know, written back on export. */
  cmForeign?: Record<string, unknown>;
}

export type CmElement = CmContext | CmRelationship;

export function isCmElement(el: unknown): el is CmElement {
  return (
    typeof el === "object" && el !== null && typeof (el as { cmKind?: unknown }).cmKind === "string"
  );
}

export function isCmContext(el: unknown): el is CmContext {
  return isCmElement(el) && el.cmKind === "context";
}

export function isCmRelationship(el: unknown): el is CmRelationship {
  return isCmElement(el) && el.cmKind === "relationship";
}
