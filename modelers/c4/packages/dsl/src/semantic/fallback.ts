import { isKeyword } from "@miragon/c4-schema-model";
import { Characters, MESSAGES } from "../syntax/index.js";
import type { Token } from "../types.js";
import { type Context, ParentContext } from "./context.js";
import { QUIET } from "./dispatch.js";
import { ElementStatements } from "./elements.js";
import type { Outcome } from "./outcome.js";
import type { Build } from "./state.js";
import type { Values } from "./sites.js";

const DIRECTIVES: ReadonlySet<string> = new Set([
  "!include",
  "!plugin",
  "!script",
  "!const",
  "!var",
  "!constant",
  "!impliedrelationships",
  "!identifiers",
  "!element",
  "!elements",
  "!relationship",
  "!relationships",
  "!docs",
  "!adrs",
  "!decisions",
  "!components",
  "!ref",
  "!extend",
]);

const WHERE: Readonly<Record<string, string>> = {
  person: "people belong in the model block",
  softwareSystem: "software systems belong in the model block",
  custom: "custom elements belong in the model block",
  container: "containers belong in a software system's block",
  component: "components belong in a container's block",
};

export class StatementFallback {
  constructor(private readonly build: Build) {}

  /** What no handler of the block takes (SPEC 3.8 rule 5, 3.7 last rows). */
  fallback(values: Values, context: Context): Outcome {
    const element = new ElementStatements(this.build).elementKeyword(values.keyword);
    if (element !== undefined) {
      this.build.reject(
        values,
        context,
        `Structurizr doesn't allow “${values.keyword}” here: ${WHERE[element.kind] ?? ""}. Move the line there.`,
        { code: "element-not-permitted", token: 0 },
      );
      return new ParentContext(context).child("unknown");
    }
    if (QUIET.has(context.kind)) return undefined;
    if (values.tokens.length === 0) {
      this.build.incompatible(
        values,
        context,
        "Structurizr opens a block only at the end of a statement. Move “{” onto the end of the line before.",
      );
      return new ParentContext(context).child("unknown");
    }
    const operator = values.tokens.indexOf("-/>");
    if (operator === 0 || operator === 1) {
      this.build.incompatible(
        values,
        context,
        StatementFallback.#misplacedNoRelationship(values, context),
        { code: "invalid-statement", token: operator },
      );
      return new ParentContext(context).child("unknown");
    }
    const { statement } = values;
    if (
      !statement.block &&
      !statement.assignee &&
      statement.tokens.every(StatementFallback.#isInvisibleToken)
    ) {
      // Words of only no-break or zero-width spaces look like a blank line, which no warning
      // about an unknown keyword explains; Structurizr fails on them as it does on one such word.
      this.build.report.incompatible({
        code: "structurizr-rejects",
        message: MESSAGES.invisibleLine,
        range: statement.range,
        anchor: this.build.anchor(statement, context),
      });
      return new ParentContext(context).child("unknown");
    }
    const archetype = StatementFallback.#unknownRelationshipArchetype(values);
    if (archetype !== undefined) {
      this.build.incompatible(
        values,
        context,
        `No relationship archetype “${archetype}” is defined above this line, so Structurizr refuses the relationship and it isn't drawn. Define it in the archetypes block, or write “->”.`,
        { code: "unresolved-reference", token: values.tokens[1]?.startsWith("--") ? 1 : 0 },
      );
      return new ParentContext(context).child("unknown");
    }
    if (isKeyword(values.keyword) || DIRECTIVES.has(values.lower)) {
      this.build.incompatible(
        values,
        context,
        `Structurizr doesn't accept “${values.keyword}” here and refuses the file. Move the line to the block it belongs to, or remove it.`,
        { code: "invalid-statement", token: 0 },
      );
      return new ParentContext(context).child("unknown");
    }
    this.build.report.note({
      code: "unknown-statement",
      severity: "warning",
      message: `Structurizr 6.2.4 doesn't know “${values.keyword}” here and refuses the file. Check the spelling; the modeler keeps the line as written.`,
      range: this.build.tokenRange(values.statement, 0),
      anchor: this.build.anchor(values.statement, context),
    });
    return new ParentContext(context).child("unknown");
  }

  /** `a --name-> b` or `--name-> b` whose archetype no handler knew. */
  static #unknownRelationshipArchetype(values: Values): string | undefined {
    const [first = "", second = ""] = values.tokens;
    const operator = second.startsWith("--") && values.tokens.length > 2 ? second : first;
    const match = /^--(.+)->$/.exec(operator);
    return match?.[1];
  }

  static #isInvisibleToken(token: Token): boolean {
    return !token.quoted && !token.textBlock && new Characters(token.raw).isInvisibleText();
  }

  /** A `-/>` that `deploymentBlock` doesn't take: Structurizr reads it nowhere else. */
  static #misplacedNoRelationship(values: Values, context: Context): string {
    if (context.kind !== "deploymentEnvironment") {
      return "Structurizr reads “-/>” only directly in a deployment environment, so it refuses the file. Move the line there, ending in “{” with “}” on the next line, or remove it.";
    }
    if (!values.statement.block) {
      return "Structurizr reads “-/>” only with a block, so it refuses the file. End the line with “{” and close the block with “}” on the next line.";
    }
    return "Structurizr expects <identifier> -/> <identifier> [description] {. Add the missing values.";
  }
}
