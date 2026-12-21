import { DOWNSTREAM_ROLES, UPSTREAM_ROLES, isSymmetricPattern } from "./types.js";
import type { BoundedContext, CmDocument, Relationship } from "./types.js";

/** A semantic finding on the map, tied to a specific relationship where relevant. */
export interface SemanticFinding {
  /** Rule identifier, e.g. "protect-or-conform". */
  readonly rule: string;
  /** Human-readable explanation for the inspector. */
  readonly message: string;
  /** The offending relationship id, if the finding is relationship-scoped. */
  readonly relationshipId?: string;
  /**
   * Which end of the relationship the finding points at (e.g. an ACL issue is
   * a downstream concern), so canvas markers can sit next to the actual
   * problem. Absent for findings about the relationship as a whole.
   */
  readonly side?: "upstream" | "downstream";
}

export interface ValidationReport {
  readonly errors: readonly SemanticFinding[];
  readonly warnings: readonly SemanticFinding[];
}

/**
 * A context map with what it can tell about itself. The data stays the read-only `CmDocument` that
 * files, share links and diagram-js read (`document`).
 */
export class ContextMap {
  private constructor(readonly document: CmDocument) {}

  static of(document: CmDocument): ContextMap {
    return new ContextMap(document);
  }

  /** No contexts and no relationships: the title alone does not count. */
  isEmpty(): boolean {
    return this.document.contexts.length === 0 && this.document.relationships.length === 0;
  }

  /** The label of the context with `id`, or the id itself when the map holds no such context. */
  contextLabel(id: string): string {
    return this.document.contexts.find((context) => context.id === id)?.label ?? id;
  }

  /**
   * Applies the 13 strategic-DDD semantic rules (rules 1-10 adopted from Context
   * Mapper, rules 11-12 from Kaiser's "Architecture for Flow", rule 13 keeps the
   * map unambiguous) to a structurally-valid document. Hard violations are
   * `errors`; soft/advisory violations are `warnings`. Never throws and never
   * blocks loading.
   */
  validate(): ValidationReport {
    const doc = this.document;
    const errors: SemanticFinding[] = [];
    const warnings: SemanticFinding[] = [];
    const contextById = new Map(doc.contexts.map((c) => [c.id, c]));

    // Rule 10: unique ids across contexts and relationships.
    const seen = new Set<string>();
    for (const c of doc.contexts) {
      if (seen.has(c.id)) errors.push({ rule: "unique-ids", message: `Duplicate id "${c.id}".` });
      seen.add(c.id);
    }
    for (const r of doc.relationships) {
      if (seen.has(r.id))
        errors.push({
          rule: "unique-ids",
          message: `Duplicate id "${r.id}".`,
          relationshipId: r.id,
        });
      seen.add(r.id);
    }

    // Rule 13: one relationship per pair, as overlapping lines cannot be told apart.
    const seenPairs = new Map<string, Relationship>();
    for (const r of doc.relationships) {
      if (r.from === r.to) continue;
      const pair = [r.from, r.to].sort().join("\u0000");
      const first = seenPairs.get(pair);
      if (first)
        errors.push({
          rule: "one-relationship-per-pair",
          message: `More than one relationship between "${contextById.get(r.from)?.label ?? r.from}" and "${contextById.get(r.to)?.label ?? r.to}"; keep only one.`,
          relationshipId: r.id,
        });
      else seenPairs.set(pair, r);
    }

    for (const r of doc.relationships) {
      ContextMap.#checkRelationship(r, contextById, errors, warnings);
    }

    return { errors, warnings };
  }

  static #checkRelationship(
    r: Relationship,
    contextById: ReadonlyMap<string, BoundedContext>,
    errors: SemanticFinding[],
    warnings: SemanticFinding[],
  ): void {
    ContextMap.#checkEnds(r, contextById, errors);
    ContextMap.#checkRoles(r, errors);
    if (r.pattern === "customer-supplier") ContextMap.#checkCustomerSupplier(r, errors, warnings);
    ContextMap.#checkCoupling(r, contextById, warnings);
  }

  static #checkEnds(
    r: Relationship,
    contextById: ReadonlyMap<string, BoundedContext>,
    errors: SemanticFinding[],
  ): void {
    // Rule 8: both endpoints must be contexts on the map.
    if (!contextById.has(r.from))
      errors.push({
        rule: "endpoints-on-map",
        message: `References unknown context "${r.from}".`,
        relationshipId: r.id,
      });
    if (!contextById.has(r.to))
      errors.push({
        rule: "endpoints-on-map",
        message: `References unknown context "${r.to}".`,
        relationshipId: r.id,
      });

    // Rule 9: no self-relationship.
    if (r.from === r.to)
      errors.push({
        rule: "no-self-relationship",
        message: `Connects a context to itself.`,
        relationshipId: r.id,
      });
  }

  static #checkRoles(r: Relationship, errors: SemanticFinding[]): void {
    const up = r.upstreamRoles ?? [];
    const down = r.downstreamRoles ?? [];

    // Rules 1 and 2: role placement (guards malformed imports).
    for (const role of up)
      if (!UPSTREAM_ROLES.includes(role))
        errors.push({
          rule: "upstream-roles",
          message: `"${role}" is not a valid upstream role (OHS, PL).`,
          relationshipId: r.id,
          side: "upstream",
        });
    for (const role of down)
      if (!DOWNSTREAM_ROLES.includes(role))
        errors.push({
          rule: "downstream-roles",
          message: `"${role}" is not a valid downstream role (ACL, CF).`,
          relationshipId: r.id,
          side: "downstream",
        });

    // Rule 4: symmetric relationships carry no integration roles.
    if (isSymmetricPattern(r.pattern) && (up.length > 0 || down.length > 0))
      errors.push({
        rule: "symmetric-integrity",
        message: `A symmetric ${r.pattern} relationship must not carry OHS/PL/ACL/CF roles.`,
        relationshipId: r.id,
      });

    // Rule 3: protect OR conform, not both.
    if (down.includes("ACL") && down.includes("CF"))
      errors.push({
        rule: "protect-or-conform",
        message: `ACL and CF are combined; choose one.`,
        relationshipId: r.id,
        side: "downstream",
      });
  }

  /** Rules 5, 6, 7: what a customer-supplier relationship allows. */
  static #checkCustomerSupplier(
    r: Relationship,
    errors: SemanticFinding[],
    warnings: SemanticFinding[],
  ): void {
    const up = r.upstreamRoles ?? [];
    const down = r.downstreamRoles ?? [];
    if (down.includes("CF"))
      errors.push({
        rule: "customer-vs-conformist",
        message: `Conformist (CF) is not applicable in a customer-supplier relationship; a customer can negotiate.`,
        relationshipId: r.id,
        side: "downstream",
      });
    if (up.includes("OHS"))
      errors.push({
        rule: "generic-vs-custom-service",
        message: `Open Host Service (OHS) is not applicable in a customer-supplier relationship; OHS is one-size-fits-all.`,
        relationshipId: r.id,
        side: "upstream",
      });
    if (down.includes("ACL"))
      warnings.push({
        rule: "protect-or-cooperate",
        message: `An ACL in a customer-supplier relationship may be unnecessary; the supplier should align with the customer.`,
        relationshipId: r.id,
        side: "downstream",
      });
  }

  /** Rules 11 and 12: what couples a context too tightly to another. */
  static #checkCoupling(
    r: Relationship,
    contextById: ReadonlyMap<string, BoundedContext>,
    warnings: SemanticFinding[],
  ): void {
    const down = r.downstreamRoles ?? [];
    // Rule 11: a core domain protects its model with an ACL instead of conforming.
    const downstreamContext = contextById.get(r.to);
    if (
      !isSymmetricPattern(r.pattern) &&
      down.includes("CF") &&
      downstreamContext?.subdomainType === "core"
    ) {
      const upstreamContext = contextById.get(r.from);
      warnings.push({
        rule: "protect-the-core",
        message: `Core domain "${downstreamContext.label}" conforms (CF) to "${upstreamContext?.label ?? r.from}"; protect the core with an ACL instead.`,
        relationshipId: r.id,
        side: "downstream",
      });
    }

    // Rule 12: a shared kernel across teams couples their delivery.
    if (r.pattern === "shared-kernel") {
      const fromTeam = contextById.get(r.from)?.team?.trim();
      const toTeam = contextById.get(r.to)?.team?.trim();
      if (fromTeam && toTeam && fromTeam !== toTeam) {
        warnings.push({
          rule: "shared-kernel-team-coupling",
          message: `A shared kernel across two teams (${fromTeam}, ${toTeam}) couples them tightly; consider a partnership or an upstream-downstream relationship.`,
          relationshipId: r.id,
        });
      }
    }
  }
}
