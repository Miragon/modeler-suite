import { expect } from "vitest";
import type { Cst, CstNode, Statement } from "../../../src/types.js";
import { parseCst, CstWalk } from "../../../src/syntax/index.js";
import { cstProblems } from "./invariants.js";

/** Parses and checks the tree against the text before a test looks at it. */
export function parseSound(text: string): Cst {
  const cst = parseCst(text);
  expect(cstProblems(text, cst)).toEqual([]);
  return cst;
}

export function valuesOf(statement: Statement | undefined): string[] {
  return statement?.tokens.map((token) => token.value) ?? [];
}

/** The token values of every statement in document order. */
export function statementValues(text: string): string[][] {
  return new CstView(parseSound(text)).statements().map(valuesOf);
}

export function kindsOf(nodes: readonly CstNode[]): string[] {
  return nodes.map((node) =>
    node.kind === "statement" ? `statement:${node.tokens[0]?.value ?? ""}` : node.kind,
  );
}

/** What a test reads of a syntax tree: its nodes and statements in document order, its codes. */
export class CstView {
  constructor(private readonly cst: Cst) {}

  nodes(): CstNode[] {
    const nodes: CstNode[] = [];
    new CstWalk(this.cst.nodes).walk((node) => nodes.push(node));
    return nodes;
  }

  statements(): Statement[] {
    return this.nodes().filter((node): node is Statement => node.kind === "statement");
  }

  codes(): string[] {
    return this.cst.syntaxDiagnostics.map(
      (diagnostic) => `${diagnostic.code}${diagnostic.rejects ? "!" : ""}`,
    );
  }
}
