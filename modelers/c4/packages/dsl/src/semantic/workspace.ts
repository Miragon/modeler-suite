import { type Context, ParentContext } from "./context.js";
import { StatementShape, type Outcome } from "./outcome.js";
import type { Build } from "./state.js";
import type { Values } from "./sites.js";

const TOP_LEVEL_DIRECTIVES: ReadonlySet<string> = new Set([
  "!const",
  "!var",
  "!include",
  "!script",
  "!plugin",
  "!impliedrelationships",
  "impliedrelationships",
  "!identifiers",
]);

export class WorkspaceStatements {
  constructor(private readonly build: Build) {}

  root(values: Values, context: Context): Outcome {
    if (values.keyword === "}") return "leaf";
    if (values.lower === "workspace") return this.#workspace(values, context);
    if (TOP_LEVEL_DIRECTIVES.has(values.lower)) return undefined;
    this.build.addOutside(values);
    return new ParentContext(context).child("opaque");
  }

  #workspace(values: Values, context: Context): Outcome {
    const statement = values.statement;
    this.build.role(statement, "workspace");
    this.build.workspaceHead.countStatement();
    if (this.build.workspaceHead.count > 1) {
      this.build.reject(
        values,
        context,
        "A file holds one workspace, and this is the second. Remove it, or merge it into the first.",
        { code: "workspace-count" },
      );
      return new ParentContext(context).child("opaque");
    }
    this.build.workspaceHead.open(statement);
    new StatementShape(this.build).checkArity(values, context, {
      grammar: "workspace [name] [description] or workspace extends <file|url>",
      minimum: 1,
      maximum: 3,
    });
    if (values.tokens[1] === "extends") {
      this.build.workspaceHead.extend(values.tokens[2]);
      this.build.openTheWorld();
      this.build.report.note({
        code: "extends-not-read",
        severity: "warning",
        message:
          "The modeler doesn't read the workspace this one extends, so its elements and views are missing on the canvas. Structurizr still reads it.",
        range: statement.head,
        anchor: this.build.anchor(statement, context),
      });
    } else {
      this.build.workspaceHead.readHead(values.tokens);
    }
    return new StatementShape(this.build).requireBlock(values, context, {
      kind: "workspace",
      anchor: () => "",
    });
  }

  /** `name` and `description` in the workspace block; a malformed one still names its statement. */
  workspaceProperty(values: Values, context: Context): Outcome {
    const statement = values.statement;
    const naming = values.lower === "name";
    this.build.role(statement, naming ? "workspaceName" : "workspaceDescription");
    const wellFormed = new StatementShape(this.build).checkArity(values, context, {
      grammar: `${values.keyword} <${values.lower}>`,
      minimum: 2,
      maximum: 2,
    });
    const value = wellFormed ? (values.tokens[1] ?? "") : undefined;
    if (naming) this.build.workspaceHead.name(statement, value);
    else this.build.workspaceHead.describe(statement, value);
    return "leaf";
  }

  block(values: Values, context: Context, which: "model" | "views"): Outcome {
    const statement = values.statement;
    this.build.role(statement, which);
    const existing = which === "model" ? this.build.modelStatement : this.build.viewsStatement;
    if (existing !== undefined) {
      this.build.reject(
        values,
        context,
        `The workspace already has a ${which} block above. Merge this one into it.`,
        { code: "duplicate-block" },
      );
      return new ParentContext(context).child("opaque");
    }
    if (which === "model") this.build.openModel(statement);
    else this.build.openViews(statement);
    return new StatementShape(this.build).requireBlock(values, context, {
      kind: which,
      anchor: () => "",
    });
  }
}
