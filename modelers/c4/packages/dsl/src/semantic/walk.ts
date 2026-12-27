import { Characters } from "../syntax/index.js";
import type { CstNode, Statement } from "../types.js";
import { ROOT, type Context, ParentContext } from "./context.js";
import { DirectiveStatements } from "./directives.js";
import { HANDLERS, QUIET } from "./dispatch.js";
import { StatementFallback } from "./fallback.js";
import { ElementStatements } from "./elements.js";
import type { Build } from "./state.js";

interface Frame {
  readonly nodes: readonly CstNode[];
  index: number;
  readonly context: Context;
  readonly parent: Statement | undefined;
}

/** The walk of one build over its syntax tree. */
export class StatementWalk {
  readonly #build: Build;
  /** The readers of the statements no block's own handler takes, built once per walk. */
  readonly #directives: DirectiveStatements;
  readonly #fallback: StatementFallback;

  constructor(build: Build) {
    this.#build = build;
    this.#directives = new DirectiveStatements(build);
    this.#fallback = new StatementFallback(build);
  }

  /**
   * Reads the tree in document order with an explicit stack, so any nesting depth the syntax tree
   * holds is read without recursion: every statement is recorded with its block and context, then
   * handed to the handler of the block it sits in.
   */
  walk(nodes: readonly CstNode[]): void {
    const stack: Frame[] = [{ nodes, index: 0, context: ROOT, parent: undefined }];
    for (let frame = stack.at(-1); frame !== undefined; frame = stack.at(-1)) {
      const node = frame.nodes[frame.index];
      if (node === undefined) {
        stack.pop();
        continue;
      }
      frame.index += 1;
      if (node.kind === "raw") {
        if (!QUIET.has(frame.context.kind)) this.#directives.rawBlock(node, frame.context);
        continue;
      }
      if (node.kind !== "statement") continue;
      this.#build.record(node, frame.parent, frame.context);
      const opened = this.#dispatch(node, frame.context);
      if (node.block)
        stack.push({ nodes: node.block.children, index: 0, context: opened, parent: node });
    }
  }

  /** The context the statement's block is read in; for a statement without one, that of a block it would open. */
  #dispatch(statement: Statement, context: Context): Context {
    const build = this.#build;
    const directives = this.#directives;
    const fallback = this.#fallback;
    const values = build.values(statement, context);
    const quiet = QUIET.has(context.kind);
    if (
      values.assignee !== undefined &&
      !new Characters(values.assignee).isAssignableIdentifier()
    ) {
      build.reject(values, context, ElementStatements.invalidIdentifier(values.assignee), {
        code: "invalid-identifier",
      });
    }
    const outcome =
      context.kind === "unresolved"
        ? (directives.earlyDirective(values, context) ??
          directives.lateDirective(values, context) ??
          "leaf")
        : quiet
          ? (HANDLERS[context.kind](build, values, context) ?? fallback.fallback(values, context))
          : (directives.earlyDirective(values, context) ??
            HANDLERS[context.kind](build, values, context) ??
            directives.lateDirective(values, context) ??
            fallback.fallback(values, context));
    if (outcome === undefined)
      return new ParentContext(context).child(quiet ? context.kind : "unknown");
    if (outcome !== "leaf") return outcome;
    if (quiet) return new ParentContext(context).child(context.kind);
    if (statement.block !== undefined) {
      build.incompatible(
        values,
        context,
        `Structurizr doesn't open a block after “${values.keyword}”. Remove “{” and the block's closing “}”.`,
      );
    }
    return new ParentContext(context).child("unknown");
  }
}
