import type ElementFactory from "diagram-js/lib/core/ElementFactory";
import type { Point } from "diagram-js/lib/util/Types";
import {
  CONTEXT_KEYS,
  RELATIONSHIP_KEYS,
  SUBDOMAIN_TYPE_SPECS,
  foreignFields,
} from "@miragon/context-maps-schema-model";
import type {
  BoundedContext,
  Relationship,
  SubdomainType,
} from "@miragon/context-maps-schema-model";
import type { CmContext, CmRelationship } from "./di-types.js";

export default class CmElementFactory {
  static $inject = ["elementFactory"];

  constructor(private readonly elementFactory: ElementFactory) {}

  createContext(ctx: BoundedContext): CmContext {
    // Boxes cannot be resized, so the fixed name and team layout needs the minimum.
    const spec = ctx.subdomainType ? SUBDOMAIN_TYPE_SPECS[ctx.subdomainType] : undefined;
    const minSize = spec?.minSize ?? { width: 120, height: 72 };
    return this.elementFactory.createShape({
      id: ctx.id,
      x: ctx.position.x,
      y: ctx.position.y,
      width: Math.max(ctx.size.width, minSize.width),
      height: Math.max(ctx.size.height, minSize.height),
      cmKind: "context",
      cmLabel: ctx.label,
      ...(ctx.subdomainType ? { subdomainType: ctx.subdomainType } : {}),
      ...(ctx.team ? { team: ctx.team } : {}),
      ...(ctx.description ? { description: ctx.description } : {}),
      ...(ctx.fill ? { fill: ctx.fill } : {}),
      ...(ctx.stroke ? { stroke: ctx.stroke } : {}),
      ...CmElementFactory.#foreignAttributes(ctx, CONTEXT_KEYS),
    } as Partial<CmContext>) as unknown as CmContext;
  }

  createRelationship(
    rel: Relationship,
    source: CmContext,
    target: CmContext,
    waypoints: Point[],
  ): CmRelationship {
    return this.elementFactory.createConnection({
      id: rel.id,
      source,
      target,
      waypoints,
      cmKind: "relationship",
      pattern: rel.pattern,
      ...(rel.upstreamRoles?.length ? { upstreamRoles: [...rel.upstreamRoles] } : {}),
      ...(rel.downstreamRoles?.length ? { downstreamRoles: [...rel.downstreamRoles] } : {}),
      ...(rel.label ? { cmLabel: rel.label } : {}),
      ...(rel.description ? { description: rel.description } : {}),
      ...(rel.implementationTechnology
        ? { implementationTechnology: rel.implementationTechnology }
        : {}),
      ...CmElementFactory.#foreignAttributes(rel, RELATIONSHIP_KEYS),
    } as unknown as Partial<CmRelationship>) as unknown as CmRelationship;
  }

  /** No type → an unclassified context (the pad's append action starts blank). */
  createNewContext(subdomainType?: SubdomainType, label?: string): CmContext {
    const size =
      (subdomainType ? SUBDOMAIN_TYPE_SPECS[subdomainType] : undefined)?.defaultSize ??
      SUBDOMAIN_TYPE_SPECS.generic.defaultSize;
    return this.elementFactory.createShape({
      width: size.width,
      height: size.height,
      cmKind: "context",
      ...(subdomainType ? { subdomainType } : {}),
      cmLabel: label ?? "New Context",
    } as Partial<CmContext>) as unknown as CmContext;
  }

  /** `{ cmForeign }` when `source` carries keys this version does not know, else nothing. */
  static #foreignAttributes(
    source: object,
    knownKeys: readonly string[],
  ): { cmForeign?: Record<string, unknown> } {
    const foreign = foreignFields(source, knownKeys);
    return Object.keys(foreign).length > 0 ? { cmForeign: foreign } : {};
  }
}
