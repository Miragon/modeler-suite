import type { MapElement } from "@miragon/wardley-schema-model";
import type { PendingUrlRef, ReportAt, UrlDefinition } from "./pending-statements.js";

/**
 * The address of a `url Name [address]` statement and where it stands, so an editor can rewrite
 * just the address: `line` is 1-based like a diagnostic's, `start` and `end` are 0-based offsets
 * into that line (end exclusive), around the address without the spaces inside the brackets.
 */
export interface UrlAddress {
  readonly name: string;
  readonly address: string;
  readonly line: number;
  readonly start: number;
  readonly end: number;
}

/** The `url Name [address]` lines of a map and the `url(Name)` references to them. */
export interface UrlStatements {
  readonly refs: readonly PendingUrlRef[];
  readonly definitions: readonly UrlDefinition[];
}

/** Resolves the url references of a map against its url definitions. */
export class UrlReferences {
  readonly #statements: UrlStatements;
  readonly #report: ReportAt;

  constructor(statements: UrlStatements, report: ReportAt) {
    this.#statements = statements;
    this.#report = report;
  }

  /**
   * Resolves `url(Name)` references into component.url / submap.urlRef. A later definition of a name
   * replaces an earlier one. Returns, in source order, the definitions to keep losslessly: those no
   * element references and those replaced.
   */
  resolve(
    elements: MapElement[],
    resolved: (element: MapElement, definition: UrlDefinition | undefined) => void,
  ): UrlDefinition[] {
    const { refs, definitions } = this.#statements;
    const report = this.#report;
    const definitionByName = new Map<string, UrlDefinition>();
    const replaced = new Set<UrlDefinition>();
    for (const definition of definitions) {
      const earlier = definitionByName.get(definition.name);
      if (earlier) {
        replaced.add(earlier);
        report(
          "url-definition-repeated",
          `Repeated url definition "${definition.name}": replaces the one on line ${earlier.lineNo}, which is kept unused`,
          definition.lineNo,
          definition.text,
        );
      }
      definitionByName.set(definition.name, definition);
    }
    const used = new Set<UrlDefinition>();
    for (const { index, ref, line, text } of refs) {
      const definition = definitionByName.get(ref);
      if (definition) used.add(definition);
      // Also accept a directly embedded address (`url(https://…)`).
      const address = definition?.address ?? (/^[a-z][\w+.-]*:\/\//i.test(ref) ? ref : undefined);
      if (!address) {
        const message = `url(${ref}) has no matching "url ${ref} [address]" line: ignored`;
        report("url-reference-not-found", message, line, text);
        continue;
      }
      const el = elements[index]!;
      if (el.elementType === "component") elements[index] = { ...el, url: address };
      else if (el.elementType === "submap") elements[index] = { ...el, urlRef: address };
      resolved(el, definition);
    }
    return definitions.filter((definition) => replaced.has(definition) || !used.has(definition));
  }

  /**
   * Where `address` stands in the source line of a url definition. The statement ends with the
   * line's last "]" (only spaces or a block's "}" follow it) and holds no "[" before its address; a
   * line that doesn't read that way gets no span.
   */
  static addressSpan(
    rawLine: string,
    statement: string,
    address: string,
  ): { start: number; end: number } | undefined {
    const statementStart = rawLine.lastIndexOf("]") + 1 - statement.length;
    if (statementStart < 0 || !rawLine.startsWith(statement, statementStart)) return undefined;
    const start = rawLine.indexOf(address, statementStart + statement.indexOf("[") + 1);
    return start < 0 ? undefined : { start, end: start + address.length };
  }
}
