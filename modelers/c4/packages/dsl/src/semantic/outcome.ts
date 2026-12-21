import type { Context } from "./context.js";
import type { Build } from "./state.js";
import type { Values } from "./sites.js";

/**
 * What a handler made of a statement: `undefined` when it is not the handler's, `"leaf"` when it
 * takes no block, else the context its block's children are read in.
 */
export type Outcome = Context | "leaf" | undefined;

export type Handler = (build: Build, values: Values, context: Context) => Outcome;

/** The grammar a statement follows and how many tokens it takes. */
export interface Arity {
  readonly grammar: string;
  readonly minimum: number;
  readonly maximum: number;
}

export class StatementShape {
  constructor(private readonly build: Build) {}

  /** Statements that open a block whether or not the line ends in `{` (R-DSL §2.6, §17 #13). */
  requireBlock(values: Values, context: Context, opened: Context): Context {
    if (values.statement.block === undefined) {
      this.build.incompatible(
        values,
        context,
        `Structurizr reads the lines after “${values.keyword}” as its block even without “{”. End the line with “{” and close the block with “}”.`,
      );
    }
    return opened;
  }

  /** The arity checks of the reference parsers: “Too many tokens” and “Expected: …”. */
  checkArity(values: Values, context: Context, { grammar, minimum, maximum }: Arity): boolean {
    const count = values.tokens.length;
    if (count > maximum) {
      this.build.incompatible(
        values,
        context,
        `Structurizr expects ${grammar} and refuses the extra values. Remove them, or quote a value that holds spaces.`,
        { code: "invalid-statement", token: maximum },
      );
      return false;
    }
    if (count < minimum) {
      this.build.incompatible(
        values,
        context,
        `Structurizr expects ${grammar}. Add the missing values.`,
      );
      return false;
    }
    return true;
  }

  isRelationshipOperator(token: string | undefined): boolean {
    if (token === undefined) return false;
    if (token.toLowerCase() === "->") return true;
    if (token.startsWith("--") && token.endsWith("->") && token.length > 4) {
      return (
        this.build.archetypes.get("relationship")?.has(token.slice(2, -2).toLowerCase()) === true
      );
    }
    return false;
  }
}
