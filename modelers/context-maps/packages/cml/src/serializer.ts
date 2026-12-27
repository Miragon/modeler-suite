import { isSymmetricPattern } from "@miragon/context-maps-schema-model";
import type { BoundedContext, CmDocument, Relationship } from "@miragon/context-maps-schema-model";

export function serializeCml(doc: CmDocument): string {
  return new CmlSerializer(doc).serialize();
}

/** Writes a document as CML, with a stub per bounded context so the text stands alone. */
class CmlSerializer {
  readonly #document: CmDocument;
  /** The CML name of each context, by id: unique, and a clean id round-trips a CML import. */
  readonly #names: ReadonlyMap<string, string>;

  constructor(document: CmDocument) {
    this.#document = document;
    this.#names = CmlSerializer.#namesOf(document.contexts);
  }

  static #namesOf(contexts: readonly BoundedContext[]): ReadonlyMap<string, string> {
    const byId = new Map<string, string>();
    const used = new Set<string>();
    for (const ctx of contexts) {
      const source = /^[A-Za-z][A-Za-z0-9_]*$/.test(ctx.id) ? ctx.id : ctx.label;
      let base =
        source
          .replace(/[^A-Za-z0-9]+/g, " ")
          .trim()
          .split(/\s+/)
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join("") || "Context";
      if (/^[0-9]/.test(base)) base = "C" + base;
      let name = base;
      let n = 2;
      while (used.has(name)) name = `${base}${n++}`;
      used.add(name);
      byId.set(ctx.id, name);
    }
    return byId;
  }

  #nameOf(ctx: BoundedContext): string {
    return this.#names.get(ctx.id) ?? ctx.id;
  }

  #nameById(id: string): string {
    const ctx = this.#document.contexts.find((c) => c.id === id);
    return ctx ? this.#nameOf(ctx) : id;
  }

  static #sanitizeMapName(title: string): string {
    const base = title
      .replace(/[^A-Za-z0-9]+/g, " ")
      .trim()
      .split(/\s+/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join("");
    return /^[A-Za-z]/.test(base) ? base : "ContextMap";
  }

  #relationshipLine(rel: Relationship): string {
    const from = this.#nameById(rel.from);
    const to = this.#nameById(rel.to);
    const suffix = rel.implementationTechnology
      ? ` {\n    implementationTechnology = "${rel.implementationTechnology}"\n  }`
      : "";

    if (isSymmetricPattern(rel.pattern)) {
      if (rel.pattern === "partnership") return `  ${from} [P]<->[P] ${to}`;
      if (rel.pattern === "shared-kernel") return `  ${from} [SK]<->[SK] ${to}`;
      // No CML keyword: a comment the parser reads back.
      return `  // Separate Ways: ${from} and ${to}`;
    }

    const up = [
      "U",
      ...(rel.pattern === "customer-supplier" ? ["S"] : []),
      ...(rel.upstreamRoles ?? []),
    ];
    const down = [
      "D",
      ...(rel.pattern === "customer-supplier" ? ["C"] : []),
      ...(rel.downstreamRoles ?? []),
    ];
    return `  ${from} [${up.join(",")}]->[${down.join(",")}] ${to}${suffix}`;
  }

  serialize(): string {
    const doc = this.#document;
    const contextNames = doc.contexts.map((ctx) => this.#nameOf(ctx));
    const lines: string[] = [];
    lines.push(`ContextMap ${CmlSerializer.#sanitizeMapName(doc.title)} {`);
    lines.push(`  type = SYSTEM_LANDSCAPE`);
    lines.push(`  state = AS_IS`);
    lines.push("");
    if (contextNames.length) lines.push(`  contains ${contextNames.join(", ")}`);
    if (doc.relationships.length) {
      lines.push("");
      for (const rel of doc.relationships) lines.push(this.#relationshipLine(rel));
    }
    lines.push("}");
    lines.push("");

    for (const ctx of doc.contexts) {
      lines.push(`BoundedContext ${this.#nameOf(ctx)}`);
    }
    lines.push("");
    return lines.join("\n");
  }
}
