/*
 * Deployment environments, nodes and instances (R-DSL §5): not drawn in v1, so only what other
 * statements resolve against is kept: identifiers, the static elements instances are of, and the
 * statements that name them (SPEC 3.5 delete cascade step 3).
 */
import type { Context } from "./context.js";
import { ElementStatements } from "./elements.js";
import { StatementShape, type Outcome } from "./outcome.js";
import type { DeploymentKind, DeploymentRecord, ElementRecord, GroupRecord } from "./records.js";
import type { Build } from "./state.js";
import type { Values } from "./sites.js";

interface DeploymentItem {
  readonly kind: DeploymentKind;
  readonly name: string;
  readonly parent?: DeploymentRecord | undefined;
  readonly instanceOf?: ElementRecord | undefined;
}

export class DeploymentStatements {
  constructor(private readonly build: Build) {}

  /** `[id =] deploymentEnvironment <name> {` in the model. */
  deploymentEnvironment(values: Values, context: Context): Outcome {
    this.build.role(values.statement, "deploymentEnvironment");
    new StatementShape(this.build).checkArity(values, context, {
      grammar: "deploymentEnvironment <name> {",
      minimum: 2,
      maximum: 2,
    });
    const name = values.tokens[1] ?? "";
    const record = this.#register(
      values,
      { ...context, environmentName: name },
      { kind: "deploymentEnvironment", name },
    );
    if (this.build.parents.get(values.statement) === this.build.modelStatement) {
      this.build.addDeploymentEnvironment(values.statement);
    }
    return {
      kind: "deploymentEnvironment",
      environmentKey: record.registerKey,
      environmentName: name,
      anchor: () => `${name} `,
    };
  }

  /**
   * `[id =] group <name> {` in an environment or a node: not drawn, but its identifier takes a
   * place in the one register (Structurizr keys it flat, it has no parent element).
   */
  deploymentElementGroup(values: Values, context: Context): Outcome {
    const identifier = values.assignee;
    if (identifier !== undefined) {
      const group: GroupRecord = {
        type: "group",
        name: values.tokens[1] ?? "",
        identifier,
        hierarchical: false,
        path: values.tokens[1] ?? "",
        parent: undefined,
        outer: undefined,
        statement: values.statement,
        members: [],
      };
      this.build.registerKey(identifier.toLowerCase(), group, values, context);
    }
    return { ...context };
  }

  /** `[id =] deploymentGroup <name>` in an environment, `deploymentGroup <ids>` in a node. */
  deploymentGroup(values: Values, context: Context): Outcome {
    this.build.role(values.statement, "deploymentGroup");
    if (context.kind === "deploymentEnvironment") {
      this.#register(values, context, { kind: "deploymentGroup", name: values.tokens[1] ?? "" });
    }
    return "leaf";
  }

  /** `[id =] deploymentNode` (or its archetype) in an environment or a node. */
  deploymentNode(values: Values, context: Context): Outcome {
    this.build.role(values.statement, "deploymentNode");
    new StatementShape(this.build).checkArity(values, context, {
      grammar: "deploymentNode <name> [description] [technology] [tags] [instances]",
      minimum: 2,
      maximum: 6,
    });
    const parent = context.kind === "deploymentNode" ? context.deployment : undefined;
    const record = this.#register(values, context, {
      kind: "deploymentNode",
      name: values.tokens[1] ?? "",
      parent,
    });
    return { ...context, kind: "deploymentNode", deployment: record, group: undefined };
  }

  /** `[id =] infrastructureNode` (or its archetype) in a node. */
  infrastructureNode(values: Values, context: Context): Outcome {
    this.build.role(values.statement, "deploymentNode");
    new StatementShape(this.build).checkArity(values, context, {
      grammar: "infrastructureNode <name> [description] [technology] [tags]",
      minimum: 2,
      maximum: 5,
    });
    const record = this.#register(values, context, {
      kind: "infrastructureNode",
      name: values.tokens[1] ?? "",
      parent: context.deployment,
    });
    return { ...context, kind: "infrastructureNode", deployment: record, group: undefined };
  }

  /** `softwareSystemInstance`, `containerInstance`, `instanceOf` in a node. */
  instance(values: Values, context: Context): Outcome {
    const statement = values.statement;
    this.build.role(statement, "instance");
    new StatementShape(this.build).checkArity(values, context, {
      grammar: `${values.keyword} <identifier> [deploymentGroups] [tags]`,
      minimum: 2,
      maximum: 4,
    });
    const reference = values.tokens[1] ?? "";
    const wanted =
      values.lower === "softwaresysteminstance"
        ? ["softwareSystem"]
        : values.lower === "containerinstance"
          ? ["container"]
          : ["softwareSystem", "container"];
    const found = this.build.lookup(
      reference,
      context,
      (candidate) => candidate.type === "element" && wanted.includes(candidate.kind),
    );
    const target = found?.target.type === "element" ? found.target : undefined;
    if (found === undefined) {
      this.build.unresolved(
        values,
        context,
        1,
        `Nothing above this line is identified by “${reference}”. Check the identifier, or define the element first.`,
      );
    } else if (target === undefined || !wanted.includes(target.kind)) {
      this.build.incompatible(
        values,
        context,
        `“${reference}” isn't a ${wanted.join(" or a ").replace("softwareSystem", "software system")}, so Structurizr can't deploy an instance of it.`,
        { code: "invalid-statement", token: 1 },
      );
    }
    const record = this.#register(values, context, {
      kind:
        wanted.length === 1 && wanted[0] === "container"
          ? "containerInstance"
          : "softwareSystemInstance",
      name: reference,
      parent: context.deployment,
      instanceOf: target,
    });
    if (target && wanted.includes(target.kind)) {
      this.build.addInstance(target, values.assignee ?? "");
      this.build.addReference({
        statement,
        token: 1,
        kind: "instance",
        written: reference,
        exact: true,
        relativeTo: found?.relativeTo,
        target,
      });
    }
    return { ...context, kind: "instance", deployment: record, group: undefined };
  }

  deploymentNodeKeyword(lower: string): boolean {
    return (
      lower === "deploymentnode" ||
      new ElementStatements(this.build).archetypeOf("deploymentNode", lower) !== undefined
    );
  }

  infrastructureNodeKeyword(lower: string): boolean {
    return (
      lower === "infrastructurenode" ||
      new ElementStatements(this.build).archetypeOf("infrastructureNode", lower) !== undefined
    );
  }

  #register(values: Values, context: Context, item: DeploymentItem): DeploymentRecord {
    const { kind, name, parent, instanceOf } = item;
    const identifier = values.assignee;
    const local = identifier?.toLowerCase() ?? this.build.anonymousKey();
    const scopeKey = parent?.registerKey ?? context.environmentKey;
    const hierarchical = this.build.mode === "hierarchical" && identifier !== undefined;
    const registerKey =
      hierarchical && kind !== "deploymentEnvironment" && scopeKey ? `${scopeKey}.${local}` : local;
    const record: DeploymentRecord = {
      type: "deployment",
      kind,
      name,
      identifier,
      registerKey,
      parent,
      environment: context.environmentName ?? name,
      statement: values.statement,
      instanceOf,
    };
    if (identifier !== undefined) {
      this.build.registerKey(registerKey, record, values, context);
    }
    this.build.addDeployment(record);
    return record;
  }
}
