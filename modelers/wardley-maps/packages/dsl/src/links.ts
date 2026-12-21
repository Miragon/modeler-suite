import type { MapEdge } from "@miragon/wardley-schema-model";
import { DslLine, keywordOf, parseCoords } from "./lexer.js";
import { DefinedFields } from "./defined-fields.js";
import type { EdgeReading, PendingLink } from "./pending-statements.js";

// A link-shaped line starting with one of these keywords may be that statement instead
// (`Title Search -> X` vs. `title Search -> X`); `title`, `evolution`, `y-axis` and `evolve` hold
// `->` themselves. The declared names decide.
const LINK_LIKE_STATEMENT_KEYWORDS: ReadonlySet<string> = new Set([
  "title",
  "style",
  "size",
  "evolution",
  "y-axis",
  "annotations",
  "annotation",
  "evolve",
  "line",
]);
// A declaration needs a tuple, which a link line has only after its `;` (`note A -> B; see [x, y]`).
// `pipeline` is not among them: read as a statement it opens or closes pipeline blocks, which would
// change what the other lines declare between the two readings, so such a line is always a link.
const DECLARATION_KEYWORDS: ReadonlySet<string> = new Set([
  "anchor",
  "component",
  "market",
  "ecosystem",
  "note",
  "pioneers",
  "settlers",
  "townplanners",
  "url",
  "build",
  "buy",
  "outsource",
  "accelerator",
  "deaccelerator",
  "submap",
]);

/** A line that may hold a link: `A -> B`, `A +> B`, `A +'value'<> B`, … */
export class LinkLine {
  readonly #line: string;
  readonly #lineNo: number;
  readonly #text: string;

  constructor(line: string, lineNo: number, text: string) {
    this.#line = line;
    this.#lineNo = lineNo;
    this.#text = text;
  }

  /** Splits `A -> B` at the FIRST arrow — plain indexOf, immune to regex backtracking. */
  static #splitDependency(core: string): { left: string; right: string } | null {
    const arrow = core.indexOf("->");
    if (arrow <= 0) return null;
    const left = core.slice(0, arrow).trim();
    const right = core.slice(arrow + 2).trim();
    return left && right ? { left, right } : null;
  }

  /**
   * Splits a flow line at the FIRST valid operator (`+>`, `+<>`, `+<`, `+'value'>`/`+'value'<>`)
   *  via a linear scan — same semantics as the previous lazy regex, but immune to backtracking.
   */
  static #splitFlow(
    core: string,
  ): { left: string; right: string; op: string; value?: string } | null {
    for (let i = 1; i < core.length; i++) {
      if (core[i] !== "+") continue;
      let j = i + 1;
      let value: string | undefined;
      if (core[j] === "'") {
        const end = core.indexOf("'", j + 1);
        if (end < 0) continue;
        value = core.slice(j + 1, end);
        j = end + 1;
      }
      const op = core.startsWith("<>", j)
        ? "<>"
        : core[j] === ">" || core[j] === "<"
          ? core[j]!
          : null;
      if (!op) continue;
      const left = core.slice(0, i).trim();
      const right = core.slice(j + op.length).trim();
      if (left && right) return { left, right, op, ...(value ? { value } : {}) };
    }
    return null;
  }

  /** The link the line holds, with its optional `; annotation`, or null. */
  read(): PendingLink | null {
    const line = this.#line;
    const lineNo = this.#lineNo;
    const text = this.#text;
    const semi = line.indexOf(";");
    const core = (semi >= 0 ? line.slice(0, semi) : line).trim();
    const label = semi >= 0 ? line.slice(semi + 1).trim() : "";
    const common = { ...(label ? { label } : {}), raw: line, lineNo, text };
    const dependency = LinkLine.#splitDependency(core);
    if (dependency) return { ...dependency, kind: "dependency", ...common };
    const flow = LinkLine.#splitFlow(core);
    if (!flow) return null;
    return {
      left: flow.left,
      right: flow.right,
      kind: "flow",
      bidirectional: flow.op === "<>",
      reverse: flow.op === "<",
      ...(flow.value ? { flowValue: flow.value } : {}),
      ...common,
    };
  }

  /**
   * Whether a link-shaped line could also be its keyword's statement; the declared names decide then.
   * A whole url definition is one too: its address may hold `->` or `+>`.
   */
  static couldBeStatement(line: string, keyword: string, after: string): boolean {
    return (
      LINK_LIKE_STATEMENT_KEYWORDS.has(keyword) ||
      (DECLARATION_KEYWORDS.has(keyword) && parseCoords(line) !== null) ||
      (keyword === "url" && new DslLine(after).readUrlDefinition() !== null)
    );
  }

  /**
   * The link names of a keyword line once the serializer has written it as its statement: lowercase
   * keyword, single spaces, `->` without spaces. Deciding on these too keeps a line read as a
   * statement from turning into a link on the next parse.
   */
  static namesAsWritten(link: PendingLink): { left: string; right: string } {
    const keyword = keywordOf(link.left);
    const nameAfterKeyword = link.left.slice(keyword.length).trim();
    return {
      left: [keyword, nameAfterKeyword].filter(Boolean).join(" "),
      right: link.right
        .split("->")
        .map((part) => part.trim())
        .join("->"),
    };
  }

  static leftNameIsDeclared(link: PendingLink, names: ReadonlySet<string>): boolean {
    return names.has(link.left) || names.has(LinkLine.namesAsWritten(link).left);
  }
}

/** The edges of a map, built from its links once every name is known. */
export class LinkEdges {
  readonly #reading: EdgeReading;

  constructor(reading: EdgeReading) {
    this.#reading = reading;
  }

  build(links: readonly PendingLink[]): MapEdge[] {
    const { idOfName, unresolved, labelOf, built } = this.#reading;
    let dependencies = 0;
    let flows = 0;
    const edges: MapEdge[] = [];
    for (const link of links) {
      const fromId = idOfName(link.left) ?? idOfName(link.writtenNames?.left ?? link.left);
      const toId = idOfName(link.right) ?? idOfName(link.writtenNames?.right ?? link.right);
      if (!fromId || !toId) {
        unresolved(link, fromId ? link.right : link.left);
        continue;
      }
      if (link.kind === "dependency") {
        const edge = new DefinedFields({
          id: `dep_${++dependencies}`,
          edgeType: "dependency",
          from: fromId,
          to: toId,
          label: labelOf(link),
        }).fields as MapEdge;
        edges.push(edge);
        built(edge, link);
        continue;
      }
      // `+<` reverses the flow direction (right -> left).
      const [from, to] = link.reverse ? [toId, fromId] : [fromId, toId];
      const edge = new DefinedFields({
        id: `flow_${++flows}`,
        edgeType: "flow",
        from,
        to,
        bidirectional: link.bidirectional ? true : undefined,
        flowValue: link.flowValue,
        label: labelOf(link),
      }).fields as MapEdge;
      edges.push(edge);
      built(edge, link);
    }
    return edges;
  }
}
