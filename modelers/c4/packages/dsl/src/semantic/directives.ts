/*
 * The directives the reference parser accepts in any block (R-DSL §2.5, §8): includes, scripts
 * and plugins, which the modeler never reads or runs (SPEC 3.7), constants, the implied
 * relationship strategy and the identifier mode.
 */
import type { ImpliedStrategy } from "@miragon/c4-schema-model";
import type { RawBlock } from "../types.js";
import { type Context, ParentContext } from "./context.js";
import { StatementShape, type Outcome } from "./outcome.js";
import type { Build } from "./state.js";
import type { Values } from "./sites.js";

const STRATEGIES: Readonly<Record<string, ImpliedStrategy>> = {
  true: "unless-any",
  false: "none",
  "com.structurizr.model.defaultimpliedrelationshipsstrategy": "none",
  "com.structurizr.model.createimpliedrelationshipsunlessanyrelationshipexistsstrategy":
    "unless-any",
  "com.structurizr.model.createimpliedrelationshipsunlesssamerelationshipexistsstrategy":
    "unless-same",
};

export class DirectiveStatements {
  constructor(private readonly build: Build) {}

  /** Read before the block's own statements, as the reference parser checks them first. */
  earlyDirective(values: Values, context: Context): Outcome {
    const statement = values.statement;
    switch (values.lower) {
      case "!include":
        this.build.role(statement, "includeFile");
        this.build.openTheWorld();
        this.build.report.note({
          code: "include-not-read",
          severity: "warning",
          message:
            "The modeler doesn't read included files, so what they define is missing on the canvas and references to it stay unresolved. Structurizr still includes them.",
          range: statement.head,
          anchor: this.build.anchor(statement, context),
        });
        return "leaf";
      case "!plugin":
      case "!script":
        this.build.role(statement, values.lower === "!plugin" ? "plugin" : "script");
        DirectiveStatements.#notRun(this.build, statement, context);
        return new ParentContext(context).child("opaque");
      default:
        return undefined;
    }
  }

  /** An inline `!script <language> {` body, kept verbatim by the syntax tree. */
  rawBlock(node: RawBlock, context: Context): void {
    DirectiveStatements.#notRun(this.build, node, context);
  }

  /** `!components` in a container: Java's component finder (R-DSL §8.6). */
  componentFinder(values: Values, context: Context): Outcome {
    this.build.role(values.statement, "components");
    DirectiveStatements.#notRun(this.build, values.statement, context);
    return new ParentContext(context).child("opaque");
  }

  /** Read after the block's own statements: constants, the implied strategy, the identifier mode. */
  lateDirective(values: Values, context: Context): Outcome {
    switch (values.lower) {
      case "!const":
      case "!var":
        return DirectiveStatements.#constant(this.build, values, context);
      case "!constant":
        this.build.role(values.statement, "constant");
        this.build.incompatible(
          values,
          context,
          "Structurizr 6.2.4 removed “!constant”. Write “!const” or “!var” instead.",
        );
        return "leaf";
      case "!impliedrelationships":
      case "impliedrelationships":
        return DirectiveStatements.#impliedStrategy(this.build, values, context);
      case "!identifiers":
        return DirectiveStatements.#identifierMode(this.build, values, context);
      default:
        return undefined;
    }
  }

  static #notRun(build: Build, node: Values["statement"] | RawBlock, context: Context): void {
    build.openTheWorld();
    build.addOpaque(node);
    const range = node.kind === "raw" ? node.range : node.head;
    const lineEnd = build.text.indexOf("\n", range.start);
    const firstLine = {
      start: range.start,
      end: lineEnd === -1 ? range.end : Math.min(range.end, lineEnd),
    };
    build.report.note({
      code: "script-not-run",
      severity: "warning",
      message:
        "The modeler never runs scripts, plugins or the component finder, so what they add is missing on the canvas. Structurizr still runs them.",
      range: firstLine,
      anchor: () => `${context.anchor()}${build.report.statementText(range)}`,
    });
  }

  static #constant(build: Build, values: Values, context: Context): Outcome {
    build.role(values.statement, "constant");
    if (
      !new StatementShape(build).checkArity(values, context, {
        grammar: `${values.keyword} <name> <value>`,
        minimum: 3,
        maximum: 3,
      })
    )
      return "leaf";
    const [, name = "", value = ""] = values.tokens;
    const problem = build.constants.define(name, value, values.lower === "!const");
    if (problem === "invalid-name") {
      build.incompatible(
        values,
        context,
        "Structurizr allows only letters, digits, “-”, “_” and “.” in a constant's name. Rename it.",
        { code: "invalid-statement", token: 1 },
      );
    } else if (problem === "taken") {
      build.incompatible(
        values,
        context,
        `A constant “${name}” already exists above, and Structurizr refuses to define it again. Rename one, or use “!var” for both.`,
        { code: "invalid-statement", token: 1 },
      );
    }
    return "leaf";
  }

  static #impliedStrategy(build: Build, values: Values, context: Context): Outcome {
    build.role(values.statement, "impliedRelationships");
    if (context.kind === "root") {
      build.incompatible(
        values,
        context,
        "Structurizr fails on “!impliedRelationships” outside the workspace block. Move it into the workspace or the model.",
        { code: "structurizr-rejects" },
      );
    }
    if (
      !new StatementShape(build).checkArity(values, context, {
        grammar: "!impliedRelationships <true|false|fqcn>",
        minimum: 2,
        maximum: 2,
      })
    )
      return "leaf";
    const option = values.tokens[1] ?? "";
    const strategy = STRATEGIES[option.toLowerCase()];
    if (strategy === undefined) {
      build.useImpliedStrategy("unless-any");
      build.report.note({
        code: "implied-strategy-unknown",
        severity: "warning",
        message: `The modeler doesn't know the strategy ${option}, so it implies relationships the default way (unless any relationship exists). Structurizr loads the class as a plugin.`,
        range: build.tokenRange(values.statement, 1),
        anchor: build.anchor(values.statement, context),
      });
      return "leaf";
    }
    build.useImpliedStrategy(strategy);
    return "leaf";
  }

  static #identifierMode(build: Build, values: Values, context: Context): Outcome {
    const allowed =
      context.kind === "workspace" || context.kind === "model" || context.kind === "root";
    if (!allowed) return undefined;
    build.role(values.statement, "identifiers");
    if (context.kind === "root") {
      build.incompatible(
        values,
        context,
        "Structurizr accepts “!identifiers” only in the workspace or the model block. Move it there.",
        { code: "structurizr-rejects" },
      );
    }
    const mode = values.tokens[1]?.toLowerCase();
    if (values.tokens.length !== 2 || (mode !== "flat" && mode !== "hierarchical")) {
      build.incompatible(values, context, "Structurizr expects !identifiers <flat|hierarchical>.");
      return "leaf";
    }
    build.switchMode(mode, values.statement.range.start);
    return "leaf";
  }
}
