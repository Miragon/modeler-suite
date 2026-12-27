/*
 * Which statement each block accepts, per context, in the order the reference parser's
 * `parse` loop checks them (R-DSL §3, SZ `StructurizrDslParser`). What no handler takes falls
 * back to SPEC 3.8: an element keyword in the wrong block rejects, a known keyword in the wrong
 * block is a compatibility error, an unknown word a warning.
 */
import { ArchetypeStatements } from "./archetypes.js";
import { type Context, type ContextKind, ParentContext } from "./context.js";
import { DeploymentStatements } from "./deployment.js";
import { DirectiveStatements } from "./directives.js";
import { ElementStatements } from "./elements.js";
import { GroupStatements } from "./groups.js";
import { StatementShape, type Handler, type Outcome } from "./outcome.js";
import type { PropertyTarget } from "./context.js";
import { RelationshipStatements } from "./relationships.js";
import type { Build } from "./state.js";
import type { Values } from "./sites.js";
import { StyleStatements } from "./styles.js";
import { ViewStatements } from "./views.js";
import { WorkspaceStatements } from "./workspace.js";

/** A handler of one build's statements. */
type BlockHandler = (values: Values, context: Context) => Outcome;

const ELEMENT_CONTEXTS: ReadonlySet<ContextKind> = new Set([
  "element",
  "deploymentNode",
  "infrastructureNode",
  "instance",
]);

/** The handlers of the blocks, on one build. */
class StatementHandlers {
  readonly #build: Build;

  constructor(build: Build) {
    this.#build = build;
  }

  #relationshipStatement(values: Values, context: Context): Outcome {
    const tokens = values.tokens;
    const explicitAllowed =
      context.kind === "model" ||
      context.kind === "deploymentEnvironment" ||
      ELEMENT_CONTEXTS.has(context.kind);
    if (
      tokens.length > 2 &&
      new StatementShape(this.#build).isRelationshipOperator(tokens[1]) &&
      explicitAllowed
    ) {
      return new RelationshipStatements(this.#build).explicitRelationship(values, context);
    }
    if (
      tokens.length >= 2 &&
      new StatementShape(this.#build).isRelationshipOperator(tokens[0]) &&
      ELEMENT_CONTEXTS.has(context.kind)
    ) {
      return new RelationshipStatements(this.#build).implicitRelationship(values, context);
    }
    return undefined;
  }

  #find(values: Values, context: Context): Outcome {
    switch (values.lower) {
      case "!element":
        return new ElementStatements(this.#build).reopenElement(values, context);
      case "!relationship":
        return new RelationshipStatements(this.#build).reopenRelationship(values, context);
      case "!ref":
      case "!extend":
        this.#build.role(values.statement, "elementReopen");
        this.#build.incompatible(
          values,
          context,
          `Structurizr 6.2.4 removed “${values.keyword}”. Write “!element” or “!relationship” instead.`,
        );
        return new ParentContext(context).child("unresolved");
      default:
        return undefined;
    }
  }

  /** `!elements <expression> {` and `!relationships <expression> {`: kept, not evaluated (SPEC 3.7). */
  #bulk(values: Values, context: Context): Outcome {
    if (values.lower !== "!elements" && values.lower !== "!relationships") return undefined;
    this.#build.role(values.statement, "bulk");
    this.#build.addOpaque(values.statement);
    this.#build.report.note({
      code: "bulk-not-evaluated",
      severity: "warning",
      message: `The modeler doesn't evaluate “${values.keyword}”, so the tags, fields and relationships it sets are missing on the canvas and the fields it could set are read-only. Structurizr still applies it.`,
      range: values.statement.head,
      anchor: this.#build.anchor(values.statement, context),
    });
    const kind = values.lower === "!elements" ? "bulkElements" : "bulkRelationships";
    return new ParentContext(context).child(kind, { element: context.element });
  }

  #properties(values: Values, context: Context, target: PropertyTarget): Outcome {
    if (values.lower !== "properties") return undefined;
    this.#build.role(values.statement, "properties");
    if (target.kind === "view" && values.statement.block) {
      target.view.propertiesBlocks.push({ statement: values.statement, entries: [] });
    }
    return new StatementShape(this.#build).requireBlock(
      values,
      context,
      new ParentContext(context).child("properties", { properties: target }),
    );
  }

  #perspectives(values: Values, context: Context): Outcome {
    if (values.lower !== "perspectives") return undefined;
    this.#build.role(values.statement, "perspectives");
    return new StatementShape(this.#build).requireBlock(
      values,
      context,
      new ParentContext(context).child("perspectives"),
    );
  }

  #docs(values: Values, context: Context): Outcome {
    if (!["!docs", "!adrs", "!decisions"].includes(values.lower)) return undefined;
    this.#build.role(values.statement, "docs");
    new StatementShape(this.#build).checkArity(values, context, {
      grammar: `${values.keyword} <path> [importer]`,
      minimum: 2,
      maximum: 3,
    });
    return values.statement.block ? new ParentContext(context).child("docs") : "leaf";
  }

  #first(values: Values, context: Context, handlers: readonly BlockHandler[]): Outcome {
    for (const handler of handlers) {
      const outcome = handler(values, context);
      if (outcome !== undefined) return outcome;
    }
    return undefined;
  }

  workspaceBlock(values: Values, context: Context): Outcome {
    const statement = values.statement;
    switch (values.lower) {
      case "name":
      case "description":
        return new WorkspaceStatements(this.#build).workspaceProperty(values, context);
      case "model":
      case "views":
        return new WorkspaceStatements(this.#build).block(values, context, values.lower);
      case "configuration":
        this.#build.role(statement, "configuration");
        return new StatementShape(this.#build).requireBlock(
          values,
          context,
          new ParentContext(context).child("configuration"),
        );
      default:
        return this.#first(values, context, [
          (v, c) => this.#properties(v, c, { kind: "ignored" }),
          (v, c) => this.#docs(v, c),
        ]);
    }
  }

  model(values: Values, context: Context): Outcome {
    const relationship = this.#relationshipStatement(values, context);
    if (relationship !== undefined) return relationship;
    const handled = this.#first(values, context, [
      (v, c) => this.#find(v, c),
      (v, c) => this.#bulk(v, c),
    ]);
    if (handled !== undefined) return handled;
    const element = new ElementStatements(this.#build).elementKeyword(values.keyword);
    if (element && ElementStatements.definesHere(element.kind, context)) {
      return new ElementStatements(this.#build).createElement(
        values,
        context,
        element.kind,
        element.archetype,
      );
    }
    switch (values.lower) {
      case "enterprise":
        this.#build.incompatible(
          values,
          context,
          "Structurizr 6.2.4 removed “enterprise”. Write a group instead: group <name> { … }.",
        );
        return new ParentContext(context).child("unknown");
      case "archetypes":
        this.#build.role(values.statement, "archetypes");
        return new StatementShape(this.#build).requireBlock(
          values,
          context,
          new ParentContext(context).child("archetypes"),
        );
      case "deploymentenvironment":
        return new DeploymentStatements(this.#build).deploymentEnvironment(values, context);
      default:
        if (this.#isGroupKeyword(values.lower))
          return new GroupStatements(this.#build).createGroup(values, context);
        return this.#properties(values, context, { kind: "model" });
    }
  }

  #isGroupKeyword(lower: string): boolean {
    return (
      lower === "group" ||
      new ElementStatements(this.#build).archetypeOf("group", lower) !== undefined
    );
  }

  element(values: Values, context: Context): Outcome {
    const record = context.element;
    const relationship = this.#relationshipStatement(values, context);
    if (relationship !== undefined || record === undefined) return relationship;
    const handled = this.#first(values, context, [
      (v, c) => this.#find(v, c),
      (v, c) => this.#bulk(v, c),
    ]);
    if (handled !== undefined) return handled;
    const kind = new ElementStatements(this.#build).elementKeyword(values.keyword);
    if (kind && ElementStatements.definesHere(kind.kind, context)) {
      return new ElementStatements(this.#build).createElement(
        values,
        context,
        kind.kind,
        kind.archetype,
      );
    }
    if (values.lower === "!components" && record.kind === "container")
      return new DirectiveStatements(this.#build).componentFinder(values, context);
    if (
      this.#isGroupKeyword(values.lower) &&
      (record.kind === "softwareSystem" || record.kind === "container")
    ) {
      return new GroupStatements(this.#build).createGroup(values, context);
    }
    const field = new ElementStatements(this.#build).elementField(values, context);
    if (field !== undefined) return field;
    if (context.group === undefined) {
      const holder = this.#first(values, context, [
        (v, c) => this.#properties(v, c, { kind: "element", element: record }),
        (v, c) => this.#perspectives(v, c),
      ]);
      if (holder !== undefined) return holder;
    }
    if (values.lower === "group" && record.kind === "component")
      return new ElementStatements(this.#build).componentGroup(values, context);
    if (record.kind !== "person" && record.kind !== "custom") return this.#docs(values, context);
    return undefined;
  }

  relationshipBlock(values: Values, context: Context): Outcome {
    const record = context.relationship;
    return this.#first(values, context, [
      (v, c) => new RelationshipStatements(this.#build).relationshipField(v, c),
      (v, c) =>
        record ? this.#properties(v, c, { kind: "relationship", relationship: record }) : undefined,
      (v, c) => this.#perspectives(v, c),
    ]);
  }

  bulkBlock(values: Values, context: Context): Outcome {
    const elements = context.kind === "bulkElements";
    const tokens = values.tokens;
    if (
      elements &&
      ((tokens.length > 2 && new StatementShape(this.#build).isRelationshipOperator(tokens[1])) ||
        (tokens.length >= 2 && new StatementShape(this.#build).isRelationshipOperator(tokens[0])))
    ) {
      this.#build.role(values.statement, "relationship");
      return new ParentContext(context).child("bulkRelationships");
    }
    const fields: Readonly<Record<string, "description" | "technology" | "tags" | "url">> = {
      tag: "tags",
      tags: "tags",
      technology: "technology",
      url: "url",
      ...(elements ? { description: "description" } : {}),
    };
    const field = fields[values.lower];
    if (field !== undefined) {
      this.#build.role(values.statement, field);
      if (elements) this.#build.markBulkElementField(field);
      else this.#build.markBulkRelationshipField(field);
      return "leaf";
    }
    return this.#first(values, context, [
      (v, c) => this.#properties(v, c, { kind: "ignored" }),
      (v, c) => this.#perspectives(v, c),
    ]);
  }

  deploymentBlock(values: Values, context: Context): Outcome {
    const tokens = values.tokens;
    // Structurizr's `tokens.size() >= 4` counts the "{", which the syntax tree's tokens leave out.
    if (
      context.kind === "deploymentEnvironment" &&
      tokens.length >= 3 &&
      tokens[1] === "-/>" &&
      values.statement.block
    ) {
      return new RelationshipStatements(this.#build).noRelationship(values, context);
    }
    const relationship = this.#relationshipStatement(values, context);
    if (relationship !== undefined) return relationship;
    const handled = this.#first(values, context, [
      (v, c) => this.#find(v, c),
      (v, c) => this.#bulk(v, c),
    ]);
    if (handled !== undefined) return handled;
    const environment = context.kind === "deploymentEnvironment";
    const node = context.kind === "deploymentNode";
    if (this.#isGroupKeyword(values.lower) && (environment || node))
      return new DeploymentStatements(this.#build).deploymentElementGroup(values, context);
    if (values.lower === "deploymentgroup" && (environment || node))
      return new DeploymentStatements(this.#build).deploymentGroup(values, context);
    if (
      new DeploymentStatements(this.#build).deploymentNodeKeyword(values.lower) &&
      (environment || node)
    )
      return new DeploymentStatements(this.#build).deploymentNode(values, context);
    if (environment) return undefined;
    if (node && new DeploymentStatements(this.#build).infrastructureNodeKeyword(values.lower))
      return new DeploymentStatements(this.#build).infrastructureNode(values, context);
    if (
      node &&
      ["instanceof", "softwaresysteminstance", "containerinstance"].includes(values.lower)
    ) {
      return new DeploymentStatements(this.#build).instance(values, context);
    }
    return this.#deploymentField(values, context);
  }

  #deploymentField(values: Values, context: Context): Outcome {
    const allowed = new Set(["tag", "tags", "description", "url"]);
    if (context.kind !== "instance") allowed.add("technology");
    if (context.kind === "deploymentNode") allowed.add("instances");
    if (context.kind === "instance") allowed.add("healthcheck");
    if (context.group !== undefined) return undefined;
    if (allowed.has(values.lower)) {
      this.#build.role(values.statement, "opaque");
      return "leaf";
    }
    return this.#first(values, context, [
      (v, c) => this.#properties(v, c, { kind: "ignored" }),
      (v, c) => this.#perspectives(v, c),
    ]);
  }

  archetypes(values: Values, context: Context): Outcome {
    const base = new ArchetypeStatements(this.#build).archetypeBase(values.keyword);
    if (base === undefined) return undefined;
    return new ArchetypeStatements(this.#build).defineArchetype(values, context, base);
  }

  archetypeBlock(values: Values, context: Context): Outcome {
    const archetype = context.archetype;
    return this.#first(values, context, [
      (v, c) => new ArchetypeStatements(this.#build).archetypeField(v, c),
      (v, c) => (archetype ? this.#properties(v, c, { kind: "archetype", archetype }) : undefined),
      (v, c) => this.#perspectives(v, c),
    ]);
  }

  property(values: Values, context: Context): Outcome {
    this.#build.role(values.statement, "property");
    const all = values.tokens;
    if (all.length !== 2) {
      this.#build.incompatible(
        values,
        context,
        "Structurizr expects one name and one value per property line. Quote a name or value that holds spaces.",
      );
      return "leaf";
    }
    const [name = "", value = ""] = all;
    const target = context.properties;
    switch (target?.kind) {
      case "element":
        target.element.properties.set(name, value);
        break;
      case "relationship":
        target.relationship.properties.set(name, value);
        break;
      case "view":
        target.view.properties.set(name, value);
        target.view.propertiesBlocks
          .at(-1)
          ?.entries.push({ statement: values.statement, key: name, value });
        break;
      case "model":
        this.#build.setModelProperty(name, value);
        break;
      case "archetype":
        target.archetype.properties.set(name, value);
    }
    return "leaf";
  }

  views(values: Values, context: Context): Outcome {
    const statement = values.statement;
    if (ViewStatements.isViewKeyword(values.lower))
      return new ViewStatements(this.#build).createView(values, context);
    switch (values.lower) {
      case "styles":
        this.#build.role(statement, "styles");
        this.#build.openStyles(statement);
        return new StatementShape(this.#build).requireBlock(
          values,
          context,
          new ParentContext(context).child("styles"),
        );
      case "theme":
      case "themes":
        return new StyleStatements(this.#build).theme(values, context);
      case "terminology":
        this.#build.role(statement, "terminology");
        return new StatementShape(this.#build).requireBlock(
          values,
          context,
          new ParentContext(context).child("terminology"),
        );
      case "branding":
        this.#build.incompatible(
          values,
          context,
          "Structurizr 6.0 removed “branding”. Remove the block.",
        );
        return new ParentContext(context).child("opaque");
      default:
        return this.#properties(values, context, { kind: "ignored" });
    }
  }

  view(values: Values, context: Context): Outcome {
    const record = context.view;
    if (record === undefined) return undefined;
    return this.#first(values, context, [
      (v, c) => this.#properties(v, c, { kind: "view", view: record }),
      (v, c) => new ViewStatements(this.#build).viewStatement(v, c),
    ]);
  }

  configuration(values: Values, context: Context): Outcome {
    switch (values.lower) {
      case "scope":
      case "visibility":
        this.#build.role(values.statement, "configuration");
        new StatementShape(this.#build).checkArity(values, context, {
          grammar: `${values.keyword} <value>`,
          minimum: 2,
          maximum: 2,
        });
        return "leaf";
      case "users":
        this.#build.role(values.statement, "configuration");
        return new StatementShape(this.#build).requireBlock(
          values,
          context,
          new ParentContext(context).child("users"),
        );
      default:
        return this.#properties(values, context, { kind: "ignored" });
    }
  }

  dynamicStep(values: Values, context: Context): Outcome {
    return this.#first(values, context, [
      (v, c) => new ViewStatements(this.#build).stepStatement(v, c),
      (v, c) => this.#properties(v, c, { kind: "ignored" }),
    ]);
  }

  elementStyle(values: Values, context: Context): Outcome {
    return this.#first(values, context, [
      (v, c) => new StyleStatements(this.#build).elementStyleStatement(v, c),
      (v, c) => this.#properties(v, c, { kind: "ignored" }),
    ]);
  }

  relationshipStyle(values: Values, context: Context): Outcome {
    return this.#first(values, context, [
      (v, c) => new StyleStatements(this.#build).relationshipStyleStatement(v, c),
      (v, c) => this.#properties(v, c, { kind: "ignored" }),
    ]);
  }
}

export const HANDLERS: Readonly<Record<ContextKind, Handler>> = {
  root: (b, v, c) => new WorkspaceStatements(b).root(v, c),
  workspace: (b, v, c) => new StatementHandlers(b).workspaceBlock(v, c),
  model: (b, v, c) => new StatementHandlers(b).model(v, c),
  element: (b, v, c) => new StatementHandlers(b).element(v, c),
  deploymentEnvironment: (b, v, c) => new StatementHandlers(b).deploymentBlock(v, c),
  deploymentNode: (b, v, c) => new StatementHandlers(b).deploymentBlock(v, c),
  infrastructureNode: (b, v, c) => new StatementHandlers(b).deploymentBlock(v, c),
  instance: (b, v, c) => new StatementHandlers(b).deploymentBlock(v, c),
  relationship: (b, v, c) => new StatementHandlers(b).relationshipBlock(v, c),
  bulkElements: (b, v, c) => new StatementHandlers(b).bulkBlock(v, c),
  bulkRelationships: (b, v, c) => new StatementHandlers(b).bulkBlock(v, c),
  archetypes: (b, v, c) => new StatementHandlers(b).archetypes(v, c),
  archetype: (b, v, c) => new StatementHandlers(b).archetypeBlock(v, c),
  properties: (b, v, c) => new StatementHandlers(b).property(v, c),
  perspectives: (build, values, context) => {
    build.role(values.statement, "perspectives");
    return values.lower === "perspective" && values.statement.block
      ? new ParentContext(context).child("perspective")
      : "leaf";
  },
  perspective: () => "leaf",
  views: (b, v, c) => new StatementHandlers(b).views(v, c),
  view: (b, v, c) => new StatementHandlers(b).view(v, c),
  dynamicStep: (b, v, c) => new StatementHandlers(b).dynamicStep(v, c),
  imageScheme: (b, v, c) => new StatementHandlers(b).view(v, c),
  animation: (b, v, c) => new ViewStatements(b).animationStep(v, c),
  styles: (b, v, c) => new StyleStatements(b).stylesStatement(v, c),
  elementStyle: (b, v, c) => new StatementHandlers(b).elementStyle(v, c),
  relationshipStyle: (b, v, c) => new StatementHandlers(b).relationshipStyle(v, c),
  terminology: (b, v, c) => new StyleStatements(b).terminologyStatement(v, c),
  configuration: (b, v, c) => new StatementHandlers(b).configuration(v, c),
  users: () => "leaf",
  docs: () => "leaf",
  opaque: () => "leaf",
  unknown: () => undefined,
  unresolved: () => "leaf",
};

/** Contexts whose children the builder doesn't interpret: no further diagnostics inside. */
export const QUIET: ReadonlySet<ContextKind> = new Set([
  "opaque",
  "unknown",
  "unresolved",
  "users",
  "docs",
  "perspective",
]);
