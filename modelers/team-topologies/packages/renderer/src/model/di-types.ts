/**
 * The canvas's model: shapes told apart by `ttKind`, and the `association` from an annotation as the
 * only connection. The exporter builds the `TtDocument` from them.
 */

import type { Connection, Shape } from "diagram-js/lib/model/Types";
import type {
  ForeignFields,
  InteractionMode,
  TeamType,
} from "@miragon/team-topologies-schema-model";

type TtKind = "team" | "interaction" | "flow" | "annotation";

/** What every Team Topologies shape carries beyond its geometry. */
interface TtShape extends Shape {
  /** Fields of the document element the modeler does not know, written back on export. */
  ttForeign?: ForeignFields;
}

export interface TtTeam extends TtShape {
  ttKind: "team";
  teamType: TeamType;
  /** Display name (separate from diagram-js `label`). */
  ttLabel?: string;
  description?: string;
  fill?: string;
  stroke?: string;
}

export interface TtInteraction extends TtShape {
  ttKind: "interaction";
  mode: InteractionMode;
  ttLabel?: string;
  fill?: string;
  stroke?: string;
}

export interface TtFlow extends TtShape {
  ttKind: "flow";
  ttLabel?: string;
}

export interface TtAnnotation extends TtShape {
  ttKind: "annotation";
  /** The annotation text (may contain line breaks). */
  ttLabel?: string;
}

export interface TtAssociation extends Connection {
  ttKind: "association";
}

export type TtElement = TtTeam | TtInteraction | TtFlow | TtAnnotation;

const SHAPE_KINDS: ReadonlySet<string> = new Set<TtKind>([
  "team",
  "interaction",
  "flow",
  "annotation",
]);

/** Anything of the canvas, read for the `ttKind` it may carry. */
type CanvasValue = { readonly ttKind?: unknown } | null | undefined;

export function isTtElement(el: unknown): el is TtElement {
  const kind = (el as CanvasValue)?.ttKind;
  return typeof kind === "string" && SHAPE_KINDS.has(kind);
}

export function isTtTeam(el: unknown): el is TtTeam {
  return (el as CanvasValue)?.ttKind === "team";
}

export function isTtInteraction(el: unknown): el is TtInteraction {
  return (el as CanvasValue)?.ttKind === "interaction";
}

export function isTtFlow(el: unknown): el is TtFlow {
  return (el as CanvasValue)?.ttKind === "flow";
}

export function isTtAnnotation(el: unknown): el is TtAnnotation {
  return (el as CanvasValue)?.ttKind === "annotation";
}

export function isTtAssociation(el: unknown): el is TtAssociation {
  return (el as CanvasValue)?.ttKind === "association";
}
