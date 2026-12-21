import type { ElementKind, Expression } from "../types.js";

/*
 * Include and exclude terms as Structurizr 6.2.4's `ExpressionParser` reads them (R-DSL §11.3),
 * branch for branch. A term it reads only by accident has no expression: its view turns read-only.
 */

const ARROW = "->";

/** One include or exclude term, read as Structurizr's `ExpressionParser` reads it. */
export class ExpressionTerm {
  readonly #text: string;

  constructor(text: string) {
    this.#text = text;
  }

  /** `ExpressionParser.isExpression`: whether the term is an expression rather than an identifier. */
  isExpression(): boolean {
    const lower = this.#text.toLowerCase();
    return (
      [
        "element==",
        "element!=",
        "element.type==",
        "element.tag==",
        "element.tag!=",
        "element.technology==",
        "element.technology!=",
        "element.group==",
        "element.parent==",
        "relationship.tag==",
        "relationship.tag!=",
        "relationship.source==",
        "relationship.destination==",
        "relationship==",
      ].some((prefix) => lower.startsWith(prefix)) ||
      lower.includes(ARROW) ||
      ExpressionTerm.#isPropertyTest(lower, "element") ||
      ExpressionTerm.#isPropertyTest(lower, "relationship")
    );
  }

  /** The expression of the term, undefined when it is not supported (SPEC 4.1). */
  expression(): Expression | undefined {
    const term = this.#text;
    if (term === "*" || term === "element==*") return { kind: "all", reluctant: false };
    if (term === "*?") return { kind: "all", reluctant: true };
    if (!this.isExpression()) return { kind: "reference", identifier: term };
    return this.#combined();
  }

  /** `parseExpression`: two operands of ` && ` or ` || `; the reference drops a third. */
  #combined(): Expression | undefined {
    const expression = this.#text;
    for (const [separator, kind] of [
      [" && ", "and"],
      [" || ", "or"],
    ] as const) {
      if (!expression.includes(separator)) continue;
      const [first = "", second = ""] = expression.split(separator);
      const left = new ExpressionTerm(first).#operand(false);
      const right = new ExpressionTerm(second).#operand(false);
      return left && right ? { kind, left, right } : undefined;
    }
    return this.#single();
  }

  #operand(combine: boolean): Expression | undefined {
    if (!this.isExpression()) return { kind: "reference", identifier: this.#text };
    return combine ? this.#combined() : this.#single();
  }

  /** `evaluateExpression`, one branch per case. */
  #single(): Expression | undefined {
    const expression = this.#text;
    if (expression.startsWith("element==")) {
      return new ExpressionTerm(expression.slice("element==".length)).#operand(false);
    }
    if (expression.startsWith("element!=")) {
      const negated = new ExpressionTerm(expression.slice("element!=".length)).#operand(false);
      return negated && { kind: "not", operand: negated };
    }
    if (expression.startsWith("relationship==")) {
      const rest = expression.slice("relationship==".length);
      return new ExpressionTerm(rest === "*" ? "*->*" : rest).#operand(false);
    }
    if (expression === ARROW) return undefined;
    if (expression.startsWith(ARROW) || expression.endsWith(ARROW)) return this.#coupling();
    if (expression.includes(ARROW)) return this.#relationshipBetween();
    return this.#elementProperty() ?? this.#relationshipProperty();
  }

  #coupling(): Expression | undefined {
    const expression = this.#text;
    const afferent = expression.startsWith(ARROW);
    let identifier = afferent ? expression.slice(ARROW.length) : expression;
    const efferent = identifier.endsWith(ARROW);
    if (efferent) identifier = identifier.slice(0, identifier.length - ARROW.length);
    const inner = new ExpressionTerm(identifier.trim()).#operand(true);
    return inner && { kind: "coupling", afferent, efferent, operand: inner };
  }

  #relationshipBetween(): Expression | undefined {
    const [sourceText = "", destinationText = ""] = this.#text.split(ARROW);
    const source = new ExpressionTerm(sourceText.trim());
    const destination = new ExpressionTerm(destinationText.trim());
    if (!source.isExpression() && !destination.isExpression()) {
      return { kind: "relationship", source: source.#text, destination: destination.#text };
    }
    if (destination.#text === "*") return source.#end("source");
    if (source.#text === "*") return destination.#end("destination");
    if (
      [source.#text, destination.#text].some(
        (side) => side.includes(" && ") || side.includes(" || "),
      )
    ) {
      return undefined;
    }
    const left = source.#end("source");
    const right = destination.#end("destination");
    return left && right ? { kind: "and", left, right } : undefined;
  }

  #end(side: "source" | "destination"): Expression | undefined {
    const inner = this.#operand(true);
    return inner && { kind: "relationshipEnd", end: side, operand: inner };
  }

  #elementProperty(): Expression | undefined {
    const expression = this.#text;
    const lower = expression.toLowerCase();
    const rest = (prefix: string) => expression.slice(prefix.length);
    if (lower.startsWith("element.parent==")) {
      return { kind: "elementParent", parent: rest("element.parent==") };
    }
    if (lower.startsWith("element.type==")) {
      const elementKind = ELEMENT_TYPES[rest("element.type==").toLowerCase()];
      return elementKind && { kind: "elementType", elementKind };
    }
    for (const [prefix, equals] of [
      ["element.tag==", true],
      ["element.tag!=", false],
    ] as const) {
      if (lower.startsWith(prefix))
        return { kind: "elementTag", equals, tags: ExpressionTerm.#tagList(rest(prefix)) };
    }
    for (const [prefix, equals] of [
      ["element.technology==", true],
      ["element.technology!=", false],
    ] as const) {
      if (lower.startsWith(prefix)) {
        return { kind: "elementTechnology", equals, technology: rest(prefix) };
      }
    }
    if (ExpressionTerm.#isPropertyTest(expression, "element")) {
      return { kind: "elementProperty", ...this.#propertyTest() };
    }
    if (lower.startsWith("element.group==")) {
      return { kind: "elementGroup", group: expression.slice(expression.indexOf("==") + 2) };
    }
    return undefined;
  }

  #relationshipProperty(): Expression | undefined {
    const expression = this.#text;
    for (const [prefix, equals] of [
      ["relationship.tag==", true],
      ["relationship.tag!=", false],
    ] as const) {
      if (expression.startsWith(prefix)) {
        return {
          kind: "relationshipTag",
          equals,
          tags: ExpressionTerm.#tagList(expression.slice(prefix.length)),
        };
      }
    }
    if (ExpressionTerm.#isPropertyTest(expression, "relationship")) {
      return { kind: "relationshipProperty", ...this.#propertyTest() };
    }
    for (const side of ["source", "destination"] as const) {
      const prefix = `relationship.${side}==`;
      if (expression.startsWith(prefix))
        return new ExpressionTerm(expression.slice(prefix.length)).#end(side);
    }
    return undefined;
  }

  #propertyTest(): { name: string; value: string } {
    const expression = this.#text;
    return {
      name: expression.slice(expression.indexOf("[") + 1, expression.indexOf("]")),
      value: expression.slice(expression.indexOf("==") + 2),
    };
  }

  /**
   * Java's `split(",")`: trailing empty parts dropped, but an empty text is one empty tag, so
   * `element.tag==` selects nothing as it does there; each tag trimmed as `hasTag` does.
   */
  static #tagList(text: string): string[] {
    if (text.length === 0) return [""];
    const parts = text.split(",");
    while (parts.length > 0 && parts[parts.length - 1] === "") parts.pop();
    return parts.map((part) => part.trim());
  }

  /**
   * `<subject>.properties[name]==value` on one line. A scan, not a pattern: `^…\[.*]==.*$`
   * backtracks polynomially on a term with many `]==`, and a term comes from the opened file.
   */
  static #isPropertyTest(expression: string, subject: "element" | "relationship"): boolean {
    const prefix = `${subject}.properties[`;
    return (
      expression.startsWith(prefix) &&
      expression.includes("]==", prefix.length) &&
      !LINE_BREAK.test(expression)
    );
  }
}

/** The expression of one include or exclude term, undefined when it is not supported (SPEC 4.1). */
export function parseExpression(term: string): Expression | undefined {
  return new ExpressionTerm(term).expression();
}

const ELEMENT_TYPES: Readonly<Record<string, ElementKind>> = {
  custom: "custom",
  person: "person",
  softwaresystem: "softwareSystem",
  container: "container",
  component: "component",
};

const LINE_BREAK = /[\n\r\u2028\u2029]/;
