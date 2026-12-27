import { parseExpression, type Expression, type ViewType } from "@miragon/c4-schema-model";
import { type Context, ParentContext } from "./context.js";
import { StatementShape, type Outcome } from "./outcome.js";
import type { ElementRecord, ReferenceSite, Target, ViewRecord } from "./records.js";
import type { Build } from "./state.js";
import type { Values } from "./sites.js";

export const STATIC_TYPES: ReadonlySet<ViewType> = new Set([
  "systemLandscape",
  "systemContext",
  "container",
  "component",
]);

interface WrittenTerm {
  readonly token: number;
  readonly text: string;
  readonly expression: Expression | undefined;
}

export class ViewContentStatements {
  constructor(private readonly build: Build) {}

  contentStatement(values: Values, context: Context, view: ViewRecord): Outcome {
    const statement = values.statement;
    switch (values.lower) {
      case "include":
      case "exclude":
        this.build.role(statement, values.lower);
        this.#viewContent(values, context, view);
        return "leaf";
      case "animationstep":
        this.build.role(statement, "animationStep");
        view.animations.push(statement);
        this.animationTerms(values, context, 1);
        return "leaf";
      case "animation":
        this.build.role(statement, "animation");
        view.animations.push(statement);
        return new StatementShape(this.build).requireBlock(
          values,
          context,
          new ParentContext(context).child("animation", { view }),
        );
      default:
        return undefined;
    }
  }

  #viewContent(values: Values, context: Context, view: ViewRecord): void {
    const kind = values.lower === "include" ? "include" : "exclude";
    if (values.tokens.length < 2) {
      this.build.incompatible(
        values,
        context,
        `Structurizr expects at least one element, relationship or expression after “${values.keyword}”. Add one.`,
      );
    }
    const terms = values.tokens.slice(1).map((text, index) => ({ token: index + 1, text }));
    view.contents.push({ statement: values.statement, kind, terms });
    for (const term of terms) {
      const expression = parseExpression(term.text);
      if (STATIC_TYPES.has(view.viewType) && expression === undefined) {
        view.unsupported = true;
        this.build.report.note({
          code: "unsupported-expression",
          severity: "warning",
          message: `The modeler can't read “${term.text}”, so it draws this view without it and keeps the view read-only. Edit the view in the text.`,
          range: this.build.tokenRange(values.statement, term.token),
          anchor: this.build.anchor(values.statement, context),
        });
      }
      this.#termReferences(
        values,
        context,
        { token: term.token, text: term.text, expression },
        "view-term",
      );
    }
  }

  /** Every identifier an expression names, as the edit layer renames and removes them (SPEC 3.3, 3.5). */
  static #expressionOperands(expression: Expression | undefined): string[] {
    if (expression === undefined) return [];
    switch (expression.kind) {
      case "reference":
        return [expression.identifier];
      case "coupling":
      case "not":
      case "relationshipEnd":
        return ViewContentStatements.#expressionOperands(expression.operand);
      case "and":
      case "or":
        return [
          ...ViewContentStatements.#expressionOperands(expression.left),
          ...ViewContentStatements.#expressionOperands(expression.right),
        ];
      case "elementParent":
        return [expression.parent];
      case "relationship":
        return [expression.source, expression.destination].filter((side) => side !== "*");
      default:
        return [];
    }
  }

  #termReferences(
    values: Values,
    context: Context,
    { token, text, expression }: WrittenTerm,
    kind: ReferenceSite["kind"],
  ): void {
    for (const written of ViewContentStatements.#expressionOperands(expression)) {
      const target: Target | undefined =
        this.build.lookup(written, context)?.target ?? this.build.relationshipNamed(written);
      if (target === undefined) {
        if (kind === "view-term") this.build.deferTerm({ values, context, token, written });
        continue;
      }
      this.build.addReference({
        statement: values.statement,
        token,
        kind,
        written,
        exact: written === text,
        relativeTo: undefined,
        target,
      });
    }
  }

  animationTerms(values: Values, context: Context, from: number): void {
    context.view?.animationSteps.push({
      statement: values.statement,
      terms: values.tokens.slice(from),
    });
    values.tokens.slice(from).forEach((text, index) => {
      const token = index + from;
      const expression = parseExpression(text);
      this.#termReferences(values, context, { token, text, expression }, "animation-term");
      if (
        expression?.kind === "reference" &&
        this.build.lookup(text, context) === undefined &&
        this.build.relationshipNamed(text) === undefined
      ) {
        this.build.unresolved(
          values,
          context,
          token,
          `Nothing above the views is identified by “${text}”, so Structurizr refuses this animation step. Check the identifier.`,
        );
      }
    });
  }

  dynamicStatement(values: Values, context: Context, view: ViewRecord): Outcome {
    const statement = values.statement;
    if (values.tokens.length === 0) {
      this.build.role(statement, "parallel");
      return { ...context };
    }
    this.build.role(statement, "dynamicStep");
    const offset = values.keyword.endsWith(":") ? 1 : 0;
    const tokens = values.tokens.slice(offset);
    if (statement.block !== undefined) {
      this.build.report.note({
        code: "structurizr-rejects",
        severity: "warning",
        message:
          "Structurizr 6.2.4 reads the “{” at the end of a dynamic step as one more value and mostly refuses the line. Move the step's url and properties out, or remove the block.",
        range: statement.block.open,
        anchor: this.build.anchor(statement, context),
      });
    }
    if (tokens.length > 1 && tokens[1] === "->") {
      if (tokens.length > 5)
        this.build.incompatible(
          values,
          context,
          "Structurizr expects [order:] <identifier> -> <identifier> [description] [technology]. Remove the extra values.",
        );
      const elements = [0, 2].flatMap((index) => this.#stepEnd(values, context, index + offset));
      this.build.addDynamicStep({
        view,
        statement,
        elements,
        relationship: undefined,
        description: tokens[3],
        technology: tokens[4],
      });
    } else {
      if (tokens.length > 2)
        this.build.incompatible(
          values,
          context,
          "Structurizr expects [order:] <relationship identifier> [description]. Remove the extra values.",
        );
      const written = tokens[0] ?? "";
      const relationship = this.build.relationshipNamed(written);
      if (relationship === undefined) {
        this.build.unresolved(
          values,
          context,
          offset,
          `No relationship above is identified by “${written}”. Check the identifier.`,
        );
      } else {
        this.build.addReference({
          statement,
          token: offset,
          kind: "dynamic-step",
          written,
          exact: true,
          relativeTo: undefined,
          target: relationship,
        });
      }
      this.build.addDynamicStep({ view, statement, elements: [], relationship });
    }
    return new ParentContext(context).child("dynamicStep");
  }

  #stepEnd(values: Values, context: Context, token: number): ElementRecord[] {
    const written = values.tokens[token] ?? "";
    const found = this.build.lookup(written, context);
    if (found === undefined) {
      this.build.unresolved(
        values,
        context,
        token,
        `Nothing above the views is identified by “${written}”, so Structurizr refuses this step. Check the identifier.`,
      );
      return [];
    }
    if (found.target.type !== "element") {
      this.build.incompatible(
        values,
        context,
        `“${written}” isn't a person, software system, container, component or custom element, so it can't take part in a dynamic step.`,
        { code: "invalid-statement", token },
      );
      return [];
    }
    this.build.addReference({
      statement: values.statement,
      token,
      kind: "dynamic-step",
      written,
      exact: true,
      relativeTo: found.relativeTo,
      target: found.target,
    });
    return [found.target];
  }

  imageStatement(values: Values, context: Context): Outcome {
    const statement = values.statement;
    switch (values.lower) {
      case "plantuml":
      case "mermaid":
      case "kroki":
      case "image": {
        this.build.role(statement, "imageContent");
        const token = values.lower === "kroki" ? 2 : 1;
        const source = values.tokens[token];
        if (source !== undefined && this.build.viewKeys.has(source) && values.lower !== "image") {
          this.build.addReference({
            statement,
            token,
            kind: "image-source",
            written: source,
            exact: true,
            relativeTo: undefined,
            target: undefined,
            viewKey: source,
          });
        }
        return "leaf";
      }
      case "light":
      case "dark":
        if (statement.block === undefined) return undefined;
        this.build.role(statement, "colourScheme");
        return { ...context, kind: "view" };
      default:
        return undefined;
    }
  }
}
