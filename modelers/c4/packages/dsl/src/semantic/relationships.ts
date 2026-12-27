/*
 * Relationship statements (R-DSL §6): `a -> b`, `-> b` and `this` inside element blocks,
 * relationship archetypes `--name->`, and the deployment forms, whose relationships connect
 * instances and are not part of the static model; for those only the references are kept.
 */
import { type Context, ParentContext } from "./context.js";
import { ElementStatements } from "./elements.js";
import { StatementShape, type Outcome } from "./outcome.js";
import {
  type ElementRecord,
  type ReferenceSite,
  type RelationshipRecord,
  type Target,
  FieldWrites,
} from "./records.js";
import type { Build } from "./state.js";
import type { Values } from "./sites.js";
import { TagList } from "./values.js";

const RELATIONSHIP_FIELDS = ["description", "technology", "tags", "url"] as const;
const DEPLOYMENT_CONTEXTS: ReadonlySet<string> = new Set([
  "deploymentEnvironment",
  "deploymentNode",
  "infrastructureNode",
  "instance",
]);

interface End {
  readonly target: Target | undefined;
  readonly token: number | undefined;
  readonly relativeTo: ElementRecord | undefined;
  readonly written: string;
}

interface Ends {
  readonly source: End;
  readonly destination: End;
}

interface ElementEnds {
  readonly source: ElementRecord;
  readonly destination: ElementRecord;
  readonly sourceToken: number | undefined;
  readonly destinationToken: number | undefined;
}

export class RelationshipStatements {
  constructor(private readonly build: Build) {}

  /** `[id =] <source> -> <destination> [description] [technology] [tags] [{]` */
  explicitRelationship(values: Values, context: Context): Outcome {
    new StatementShape(this.build).checkArity(values, context, {
      grammar: "<identifier> -> <identifier> [description] [technology] [tags]",
      minimum: 3,
      maximum: 6,
    });
    const source = this.#resolveEnd(values, context, 0);
    const destination = this.#resolveEnd(values, context, 2);
    return this.#relationship(values, context, { source, destination }, 3);
  }

  /** `[id =] -> <destination> [description] [technology] [tags] [{]` inside an element block. */
  implicitRelationship(values: Values, context: Context): Outcome {
    new StatementShape(this.build).checkArity(values, context, {
      grammar: "-> <identifier> [description] [technology] [tags]",
      minimum: 2,
      maximum: 5,
    });
    const destination = this.#resolveEnd(values, context, 1, false);
    return this.#relationship(
      values,
      context,
      { source: RelationshipStatements.#scopeEnd(context), destination },
      2,
    );
  }

  /** `tag`, `tags`, `url` inside a relationship block or a `!relationship` re-open. */
  relationshipField(values: Values, context: Context): Outcome {
    const record = context.relationship;
    if (record === undefined) return undefined;
    const form = context.reopened ? "reopen" : "statement";
    const statement = values.statement;
    switch (values.lower) {
      case "tag":
      case "tags":
        this.build.role(statement, "tags");
        if (values.tokens.length < 2) {
          this.build.incompatible(
            values,
            context,
            "Structurizr expects tags <tags> [tags]. Add the tags.",
          );
          return "leaf";
        }
        record.writes.tags.push({
          form,
          statement,
          token: 1,
          substituted: values.substituted.slice(1).some(Boolean),
        });
        record.tagSources += 1;
        for (const value of values.tokens.slice(1))
          ElementStatements.addTags(record.ownTags, new TagList(value).tags());
        return "leaf";
      case "url":
        this.build.role(statement, "url");
        if (
          !new StatementShape(this.build).checkArity(values, context, {
            grammar: "url <url>",
            minimum: 2,
            maximum: 2,
          })
        )
          return "leaf";
        record.writes.url.push({
          form,
          statement,
          token: 1,
          substituted: values.substituted[1] === true,
        });
        record.url = new ElementStatements(this.build).checkedUrl(values, context);
        return "leaf";
      default:
        return undefined;
    }
  }

  /** `!relationship <identifier|canonical name>` (R-DSL §8.4). */
  reopenRelationship(values: Values, context: Context): Outcome {
    this.build.role(values.statement, "relationshipReopen");
    if (values.assignee !== undefined) {
      this.build.incompatible(
        values,
        context,
        "Structurizr 6.2.4 refuses an identifier on “!relationship”. Remove the assignment.",
      );
    }
    if (
      !new StatementShape(this.build).checkArity(values, context, {
        grammar: "!relationship <identifier|canonical name>",
        minimum: 2,
        maximum: 2,
      })
    ) {
      return new ParentContext(context).child("unresolved");
    }
    const reference = values.tokens[1] ?? "";
    const found = reference.startsWith("Relationship://")
      ? this.build.relationships.find(
          (record) => RelationshipStatements.#relationshipCanonicalName(record) === reference,
        )
      : this.build.relationshipNamed(reference);
    if (found === undefined) {
      if (!this.build.deploymentRelationshipNamed(reference)) {
        this.build.unresolved(
          values,
          context,
          1,
          `No relationship is identified by “${reference}”, so Structurizr can't re-open it. Check the identifier, or name the relationship where it is defined.`,
        );
      }
      return new ParentContext(context).child("unresolved");
    }
    found.reopens.push(values.statement);
    return { kind: "relationship", relationship: found, reopened: true, anchor: context.anchor };
  }

  /** `source -/> destination [description] {` in a deployment environment (R-DSL §6.5). */
  noRelationship(values: Values, context: Context): Outcome {
    this.build.role(values.statement, "noRelationship");
    new StatementShape(this.build).checkArity(values, context, {
      grammar: "<identifier> -/> <identifier> [description] {",
      minimum: 3,
      maximum: 4,
    });
    const [source, destination] = [0, 2].map((token) => {
      const end = this.#resolveEnd(values, context, token);
      const site = RelationshipStatements.#siteOf(values, end, "no-relationship");
      if (site) this.build.addReference(site);
      else if (end.target === undefined) {
        this.build.unresolved(
          values,
          context,
          token,
          `“${end.written}” isn't defined above this line. Check the identifier.`,
        );
      }
      return end.target;
    });
    this.build.addNoRelationship({
      values,
      context,
      source,
      destination,
      description: values.tokens[3],
    });
    return { ...context, kind: "deploymentEnvironment" };
  }

  /** `this` names the element in scope only in the explicit form (`ExplicitRelationshipParser.findElement`). */
  #resolveEnd(values: Values, context: Context, token: number, thisAllowed = true): End {
    const written = values.tokens[token] ?? "";
    const found = this.build.lookup(written, context);
    if (found) return { target: found.target, token, relativeTo: found.relativeTo, written };
    if (thisAllowed && written.toLowerCase() === "this") {
      const scope = context.element ?? context.deployment;
      return { target: scope, token: undefined, relativeTo: undefined, written };
    }
    return { target: undefined, token, relativeTo: undefined, written };
  }

  static #scopeEnd(context: Context): End {
    return {
      target: context.element ?? context.deployment,
      token: undefined,
      relativeTo: undefined,
      written: "",
    };
  }

  static #siteOf(values: Values, end: End, kind: ReferenceSite["kind"]): ReferenceSite | undefined {
    if (end.token === undefined || end.target === undefined) return undefined;
    return {
      statement: values.statement,
      token: end.token,
      kind,
      written: end.written,
      exact: true,
      relativeTo: end.relativeTo,
      target: end.target,
    };
  }

  #relationship(values: Values, context: Context, ends: Ends, firstSlot: number): Outcome {
    const { source, destination } = ends;
    const statement = values.statement;
    this.build.role(statement, "relationship");
    const deployment = DEPLOYMENT_CONTEXTS.has(context.kind);
    const kind = deployment ? "deployment-relationship" : undefined;
    for (const [end, role] of [
      [source, "relationship-source"],
      [destination, "relationship-destination"],
    ] as const) {
      const site = RelationshipStatements.#siteOf(values, end, kind ?? role);
      if (site) this.build.addReference(site);
    }
    if (!this.#ends(values, context, ends)) return new ParentContext(context).child("relationship");
    if (deployment || source.target?.type !== "element" || destination.target?.type !== "element") {
      if (deployment) this.#registerDeploymentRelationship(values, context);
      else this.#notPermitted(values, context, source.target, destination.target);
      return new ParentContext(context).child("relationship");
    }
    const operator = values.tokens[firstSlot - 2] ?? "->";
    const archetype = new ElementStatements(this.build).archetypeOf(
      "relationship",
      operator.startsWith("--") ? operator.slice(2, -2) : "->",
    );
    const record = this.#newRelationship(
      values,
      {
        source: source.target,
        destination: destination.target,
        sourceToken: source.token,
        destinationToken: destination.token,
      },
      firstSlot,
    );
    if (archetype) {
      record.description = archetype.description;
      record.technology = archetype.technology;
      ElementStatements.addTags(record.archetypeTags, archetype.tags);
      for (const [name, value] of archetype.properties) record.properties.set(name, value);
      for (const field of ["description", "technology", "tags"] as const) {
        if (field === "tags" ? archetype.tags.length > 0 : archetype[field] !== "") {
          record.writes[field].push({
            form: "archetype",
            statement,
            token: undefined,
            substituted: false,
          });
        }
      }
    }
    RelationshipStatements.#positional(values, record, firstSlot);
    if (RelationshipStatements.#ancestorRelationship(record)) {
      this.build.report.incompatible({
        code: "relationship-to-ancestor",
        message:
          "Structurizr refuses a relationship between an element and the element it is inside, so it isn't drawn. Connect it to a sibling or to an element outside instead.",
        range: statement.head,
        anchor: this.build.anchor(statement, context),
      });
      return { kind: "relationship", relationship: record, anchor: context.anchor };
    }
    if (values.assignee !== undefined) {
      this.build.registerKey(values.assignee, record, values, context);
    }
    this.build.addRelationship(record);
    return { kind: "relationship", relationship: record, anchor: context.anchor };
  }

  /** Its identifier takes a place in the one register, so `!relationship` and duplicates see it. */
  #registerDeploymentRelationship(values: Values, context: Context): void {
    const identifier = values.assignee;
    if (identifier === undefined) return;
    this.build.registerKey(
      identifier.toLowerCase(),
      {
        type: "deployment",
        kind: "deploymentRelationship",
        name: identifier,
        identifier,
        registerKey: identifier.toLowerCase(),
        parent: context.deployment,
        environment: context.environmentName ?? "",
        statement: values.statement,
        instanceOf: undefined,
      },
      values,
      context,
    );
  }

  #newRelationship(values: Values, ends: ElementEnds, firstSlot: number): RelationshipRecord {
    const { source, destination, sourceToken, destinationToken } = ends;
    return {
      type: "relationship",
      order: this.build.relationships.length,
      source,
      destination,
      identifier: values.assignee,
      statement: values.statement,
      form: firstSlot === 3 ? "explicit" : "implicit",
      sourceToken,
      destinationToken,
      strategy: this.build.strategy,
      reopens: [],
      description: "",
      technology: "",
      archetypeTags: [],
      ownTags: [],
      url: undefined,
      properties: new Map(),
      writes: new FieldWrites(RELATIONSHIP_FIELDS).empty(),
      tagSources: 0,
      refused: false,
    };
  }

  static #positional(values: Values, record: RelationshipRecord, firstSlot: number): void {
    const slots = [
      ["description", firstSlot],
      ["technology", firstSlot + 1],
      ["tags", firstSlot + 2],
    ] as const;
    for (const [field, token] of slots) {
      const value = values.tokens[token];
      if (value === undefined) continue;
      record.writes[field].push({
        form: "positional",
        statement: values.statement,
        token,
        substituted: values.substituted[token] === true,
      });
      if (field === "tags") {
        record.tagSources += 1;
        ElementStatements.addTags(record.ownTags, new TagList(value).tags());
      } else {
        record[field] = value;
      }
    }
  }

  #ends(values: Values, context: Context, { source, destination }: Ends): boolean {
    if (source.target === undefined) {
      this.build.unresolved(
        values,
        context,
        source.token ?? 0,
        `The source “${source.written}” isn't defined above this line, so the relationship isn't drawn. Structurizr reads top to bottom: define the element first, or check the identifier.`,
      );
    }
    if (destination.target === undefined) {
      this.build.unresolved(
        values,
        context,
        destination.token,
        `The destination “${destination.written}” isn't defined above this line, so the relationship isn't drawn. Structurizr reads top to bottom: define the element first, or check the identifier.`,
      );
    }
    return source.target !== undefined && destination.target !== undefined;
  }

  #notPermitted(
    values: Values,
    context: Context,
    source: Target | undefined,
    destination: Target | undefined,
  ): void {
    const describe = (target: Target | undefined) =>
      target?.type === "group"
        ? `the group ${target.name}`
        : target?.type === "deployment"
          ? `the deployment item ${target.name}`
          : "that item";
    const odd = source?.type !== "element" ? source : destination;
    this.build.report.incompatible({
      code: "relationship-not-permitted",
      message: `Structurizr doesn't permit a relationship with ${describe(odd)} here, so it isn't drawn. Connect people, software systems, containers, components or custom elements.`,
      range: values.statement.head,
      anchor: this.build.anchor(values.statement, context),
    });
  }

  /** `Model.isChildOf`: people are never inside anything. */
  static #ancestorRelationship(record: RelationshipRecord): boolean {
    if (record.source.kind === "person" || record.destination.kind === "person") return false;
    const isAncestor = (candidate: ElementRecord, of: ElementRecord) => {
      for (let parent = of.parent; parent; parent = parent.parent) {
        if (parent === candidate) return true;
      }
      return false;
    };
    return (
      isAncestor(record.source, record.destination) || isAncestor(record.destination, record.source)
    );
  }

  static #relationshipCanonicalName(record: RelationshipRecord): string {
    const format = (name: string) => name.replaceAll(".", "").replaceAll("/", "");
    const canonical = (element: ElementRecord) => {
      const names: string[] = [];
      for (let current: ElementRecord | undefined = element; current; current = current.parent) {
        names.unshift(format(current.name));
      }
      const prefix = {
        person: "Person://",
        softwareSystem: "SoftwareSystem://",
        container: "Container://",
        component: "Component://",
        custom: "Custom://",
      }[element.kind];
      return `${prefix}${names.join(".")}`;
    };
    const base = `Relationship://${canonical(record.source)} -> ${canonical(record.destination)}`;
    return record.description === "" ? base : `${base} (${record.description})`;
  }
}
