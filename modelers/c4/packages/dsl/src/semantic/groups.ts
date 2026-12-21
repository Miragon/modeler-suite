import type { Context } from "./context.js";
import type { Outcome } from "./outcome.js";
import type { GroupRecord } from "./records.js";
import type { Build } from "./state.js";
import type { Values } from "./sites.js";

export class GroupStatements {
  constructor(private readonly build: Build) {}

  /** `group <name> {` in the model, a system or a container (R-DSL §5). */
  createGroup(values: Values, context: Context): Outcome {
    const statement = values.statement;
    this.build.role(statement, "group");
    if (values.tokens.length !== 2 || statement.block === undefined) {
      this.build.incompatible(
        values,
        context,
        "Structurizr expects group <name> { here. Give the group one name and open its block with “{”.",
      );
    }
    const name = values.tokens[1] ?? "";
    const outer = context.group;
    let path = name;
    if (outer) {
      const separator = this.build.modelProperties.get("structurizr.groupSeparator") ?? "";
      if (separator === "") {
        this.build.incompatible(
          values,
          context,
          "Structurizr nests groups only when the model sets “structurizr.groupSeparator”. Add it to the model's properties, for example “structurizr.groupSeparator /”.",
        );
      }
      path = `${outer.path}${separator === "" ? "/" : separator}${name}`;
    }
    const parent = context.kind === "element" ? context.element : undefined;
    const hierarchical = this.build.mode === "hierarchical" && parent !== undefined;
    const group: GroupRecord = {
      type: "group",
      name,
      identifier: values.assignee,
      hierarchical,
      path,
      parent,
      outer,
      statement,
      members: [],
    };
    if (values.assignee !== undefined) {
      const local = values.assignee.toLowerCase();
      const key = hierarchical ? `${parent.registerKey}.${local}` : local;
      this.build.registerKey(key, group, values, context);
    }
    this.build.addGroup(group);
    return { ...context, group };
  }
}
