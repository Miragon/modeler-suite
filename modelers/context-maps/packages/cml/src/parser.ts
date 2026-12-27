import {
  DOCUMENT_VERSION,
  SUBDOMAIN_TYPE_SPECS,
  isSymmetricPattern,
} from "@miragon/context-maps-schema-model";
import type {
  BoundedContext,
  CmDocument,
  DownstreamRole,
  Relationship,
  RelationshipPattern,
  UpstreamRole,
} from "@miragon/context-maps-schema-model";

export interface CmlDiagnostic {
  severity: "warning" | "error";
  message: string;
}

export interface CmlParseResult {
  document: CmDocument;
  diagnostics: CmlDiagnostic[];
}

/** `reversed`: the left operand is downstream, as A is the customer in `A Customer-Supplier B`. */
const KEYWORD_PATTERN: Record<string, { pattern: RelationshipPattern; reversed?: boolean }> = {
  PARTNERSHIP: { pattern: "partnership" },
  "SHARED-KERNEL": { pattern: "shared-kernel" },
  SHAREDKERNEL: { pattern: "shared-kernel" },
  "CUSTOMER-SUPPLIER": { pattern: "customer-supplier", reversed: true },
  "SUPPLIER-CUSTOMER": { pattern: "customer-supplier" },
  "UPSTREAM-DOWNSTREAM": { pattern: "upstream-downstream" },
  "DOWNSTREAM-UPSTREAM": { pattern: "upstream-downstream", reversed: true },
  "SEPARATE-WAYS": { pattern: "separate-ways" },
};

interface RawRelationship {
  from: string;
  to: string;
  pattern: RelationshipPattern;
  upstreamRoles?: UpstreamRole[];
  downstreamRoles?: DownstreamRole[];
  implementationTechnology?: string;
}

const KNOWN_BRACKET_TOKENS: ReadonlySet<string> = new Set([
  "U",
  "D",
  "S",
  "C",
  "P",
  "SK",
  "OHS",
  "PL",
  "ACL",
  "CF",
  "CONFORMIST",
]);

export function parseCml(text: string): CmlParseResult {
  return new CmlParser(text).parse();
}

/**
 * Reads the strategic subset of CML into a document, with a diagnostic for what it skips (tactical
 * constructs, standalone bounded-context bodies). A linear scan, as the input is untrusted.
 */
class CmlParser {
  readonly #text: string;

  constructor(text: string) {
    this.#text = text;
  }

  /** A scanner, not a regex: the regex is polynomial (ReDoS) on an unterminated block comment. */
  static #stripComments(text: string): string {
    let out = "";
    let cursor = 0;
    let i = 0;
    while (i < text.length) {
      if (text[i] === "/" && text[i + 1] === "*") {
        out += text.slice(cursor, i) + " ";
        const end = text.indexOf("*/", i + 2);
        if (end === -1) return out;
        i = cursor = end + 2;
      } else if (text[i] === "/" && text[i + 1] === "/") {
        out += text.slice(cursor, i) + " ";
        const newline = text.indexOf("\n", i + 2);
        if (newline === -1) return out;
        i = cursor = newline; // keep the newline in the output
      } else {
        i++;
      }
    }
    return out + text.slice(cursor);
  }

  static #extractBraceBody(text: string, from: number): { body: string; end: number } | null {
    const open = text.indexOf("{", from);
    if (open === -1) return null;
    let depth = 0;
    for (let i = open; i < text.length; i++) {
      if (text[i] === "{") depth++;
      else if (text[i] === "}") {
        depth--;
        if (depth === 0) return { body: text.slice(open + 1, i), end: i };
      }
    }
    return null;
  }

  static #parseBracket(bracket: string | undefined): string[] {
    if (!bracket) return [];
    return bracket
      .replace(/^\[|\]$/g, "")
      .split(",")
      .map((t) => t.trim().toUpperCase())
      .filter(Boolean);
  }

  static #toUpstreamRoles(tokens: string[]): UpstreamRole[] {
    const roles: UpstreamRole[] = [];
    if (tokens.includes("OHS")) roles.push("OHS");
    if (tokens.includes("PL")) roles.push("PL");
    return roles;
  }

  static #toDownstreamRoles(tokens: string[]): DownstreamRole[] {
    const roles: DownstreamRole[] = [];
    if (tokens.includes("ACL")) roles.push("ACL");
    if (tokens.includes("CF") || tokens.includes("CONFORMIST")) roles.push("CF");
    return roles;
  }

  static #parseRelationshipStatement(
    stmt: string,
    diagnostics: CmlDiagnostic[],
  ): RawRelationship | null {
    const body = CmlParser.#extractBraceBody(stmt, 0);
    const head = body ? stmt.slice(0, stmt.indexOf("{")) : stmt;
    let implementationTechnology: string | undefined;
    if (body) {
      const m = body.body.match(/implementationTechnology\s*=\s*"([^"]*)"/);
      if (m) implementationTechnology = m[1];
    }

    // Bracket-arrow form: A [roles]? (<->|->|<-) [roles]? B
    const arrow = head.match(/(\w+)\s*(\[[^\]]*\])?\s*(<->|->|<-)\s*(\[[^\]]*\])?\s*(\w+)/);
    if (arrow) {
      const [, leftName, leftBracket, dir, rightBracket, rightName] = arrow;
      const leftTokens = CmlParser.#parseBracket(leftBracket);
      const rightTokens = CmlParser.#parseBracket(rightBracket);
      for (const token of [...leftTokens, ...rightTokens]) {
        if (!KNOWN_BRACKET_TOKENS.has(token)) {
          diagnostics.push({
            severity: "warning",
            message: `Unknown role "${token}" in "${leftName} … ${rightName}"; ignored.`,
          });
        }
      }

      if (dir === "<->") {
        const all = [...leftTokens, ...rightTokens];
        const pattern: RelationshipPattern = all.includes("SK") ? "shared-kernel" : "partnership";
        return { from: leftName, to: rightName, pattern };
      }

      const upstreamName = dir === "->" ? leftName : rightName;
      const downstreamName = dir === "->" ? rightName : leftName;
      const upstreamTokens = dir === "->" ? leftTokens : rightTokens;
      const downstreamTokens = dir === "->" ? rightTokens : leftTokens;

      const isCustomerSupplier = upstreamTokens.includes("S") || downstreamTokens.includes("C");
      const pattern: RelationshipPattern = isCustomerSupplier
        ? "customer-supplier"
        : "upstream-downstream";
      const upstreamRoles = CmlParser.#toUpstreamRoles(upstreamTokens);
      const downstreamRoles = CmlParser.#toDownstreamRoles(downstreamTokens);
      return {
        from: upstreamName,
        to: downstreamName,
        pattern,
        upstreamRoles: upstreamRoles.length ? upstreamRoles : undefined,
        downstreamRoles: downstreamRoles.length ? downstreamRoles : undefined,
        implementationTechnology,
      };
    }

    // Keyword form: A <Keyword> B
    const keyword = head.match(/(\w+)\s+([A-Za-z-]+)\s+(\w+)/);
    if (keyword) {
      const entry = KEYWORD_PATTERN[keyword[2].toUpperCase()];
      if (entry) {
        const [from, to] = entry.reversed ? [keyword[3], keyword[1]] : [keyword[1], keyword[3]];
        return { from, to, pattern: entry.pattern };
      }
    }
    return null;
  }

  /** CML carries no geometry. */
  static #layout(index: number): { x: number; y: number } {
    const cols = 3;
    const col = index % cols;
    const row = Math.floor(index / cols);
    return { x: 60 + col * 320, y: 80 + row * 220 };
  }

  parse(): CmlParseResult {
    const text = this.#text;
    const diagnostics: CmlDiagnostic[] = [];

    // Separate Ways has no CML keyword: the serializer writes it as a comment, read here first.
    const separateWays: Array<{ from: string; to: string }> = [];
    for (const m of text.matchAll(/\/\/\s*Separate Ways:\s*(\w+)\s+and\s+(\w+)/gi)) {
      separateWays.push({ from: m[1], to: m[2] });
    }

    const clean = CmlParser.#stripComments(text);

    const mapStart = clean.match(/ContextMap\s+(\w+)?/);
    if (!mapStart) {
      return {
        document: {
          version: DOCUMENT_VERSION,
          title: "Imported context map",
          contexts: [],
          relationships: [],
        },
        diagnostics: [{ severity: "error", message: "No `ContextMap` block found." }],
      };
    }
    const title = mapStart[1] ?? "Imported context map";
    const brace = CmlParser.#extractBraceBody(clean, mapStart.index ?? 0);
    if (!brace) {
      return {
        document: { version: DOCUMENT_VERSION, title, contexts: [], relationships: [] },
        diagnostics: [{ severity: "error", message: "Unterminated `ContextMap { ... }` block." }],
      };
    }
    const mapBody = brace.body;

    const names = new Set<string>();
    for (const m of mapBody.matchAll(/contains\s+([A-Za-z0-9_,\s]+?)(?=\n|contains|$)/g)) {
      for (const raw of m[1].split(/[,\s]+/)) {
        const name = raw.trim();
        if (name) names.add(name);
      }
    }

    const withoutMeta = mapBody
      .replace(/contains\s+[A-Za-z0-9_,\s]+?(?=\n|$)/g, "\n")
      .replace(/\b(type|state)\s*=\s*\w+/g, "\n");

    const rawRels: RawRelationship[] = [];
    const stmtRe =
      /(\w+\s*(?:\[[^\]]*\])?\s*(?:<->|->|<-)\s*(?:\[[^\]]*\])?\s*\w+|\w+\s+[A-Za-z-]+\s+\w+)(\s*\{[^}]*\})?/g;
    for (const m of withoutMeta.matchAll(stmtRe)) {
      const stmt = m[1] + (m[2] ?? "");
      const rel = CmlParser.#parseRelationshipStatement(stmt, diagnostics);
      if (rel) {
        rawRels.push(rel);
        names.add(rel.from);
        names.add(rel.to);
      } else if (/<->|->|<-/.test(m[1])) {
        // Only an arrow is unambiguous: any three words match the keyword form.
        diagnostics.push({
          severity: "warning",
          message: `Could not parse relationship statement "${m[1].trim()}"; skipped.`,
        });
      }
    }
    for (const sw of separateWays) {
      if (sw.from === sw.to) continue;
      rawRels.push({ from: sw.from, to: sw.to, pattern: "separate-ways" });
      names.add(sw.from);
      names.add(sw.to);
    }

    const orderedNames = [...names];
    const contexts: BoundedContext[] = orderedNames.map((name, i) => ({
      id: name,
      label: name,
      position: CmlParser.#layout(i),
      size: { ...SUBDOMAIN_TYPE_SPECS.supporting.defaultSize },
    }));

    const relationships: Relationship[] = rawRels.map((r, index) => {
      const roles = isSymmetricPattern(r.pattern)
        ? {}
        : {
            ...(r.upstreamRoles?.length ? { upstreamRoles: r.upstreamRoles } : {}),
            ...(r.downstreamRoles?.length ? { downstreamRoles: r.downstreamRoles } : {}),
          };
      return {
        id: `rel_cml_${index + 1}`,
        from: r.from,
        to: r.to,
        pattern: r.pattern,
        ...roles,
        ...(r.implementationTechnology
          ? { implementationTechnology: r.implementationTechnology }
          : {}),
      };
    });

    return {
      document: { version: DOCUMENT_VERSION, title, contexts, relationships },
      diagnostics,
    };
  }
}
