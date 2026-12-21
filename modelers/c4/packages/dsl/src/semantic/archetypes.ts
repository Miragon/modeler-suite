import {
  type ArchetypeBase,
  type ArchetypeRecord,
  type Context,
  ParentContext,
} from "./context.js";
import { ElementStatements } from "./elements.js";
import { StatementShape, type Outcome } from "./outcome.js";
import type { Build } from "./state.js";
import type { Values } from "./sites.js";
import { TagList } from "./values.js";

export class ArchetypeStatements {
  constructor(private readonly build: Build) {}

  /** `archetypes { … }` definitions (R-DSL §9). */
  defineArchetype(values: Values, context: Context, base: ArchetypeBase): Outcome {
    this.build.role(values.statement, "archetype");
    const name = (values.assignee ?? (base === "relationship" ? "->" : base)).toLowerCase();
    const parentName = values.keyword.startsWith("--")
      ? values.keyword.slice(2, -2)
      : values.keyword;
    const parent = new ElementStatements(this.build).archetypeOf(base, parentName);
    const archetype: ArchetypeRecord = {
      name,
      base,
      metadata: parent?.metadata ?? "",
      description: parent?.description ?? "",
      technology: parent?.technology ?? "",
      tags: [...(parent?.tags ?? [])],
      properties: new Map(),
    };
    this.build.addArchetype(base, name, archetype);
    if (base === "group") return "leaf";
    return new ParentContext(context).child("archetype", { archetype });
  }

  /** The base type an archetype definition's keyword names (`container`, `application`, `->`, `--https->`). */
  archetypeBase(keyword: string): ArchetypeBase | undefined {
    const lower = keyword.toLowerCase();
    if (lower === "->") return "relationship";
    if (keyword.startsWith("--") && keyword.endsWith("->")) {
      return new ElementStatements(this.build).archetypeOf("relationship", keyword.slice(2, -2))
        ? "relationship"
        : undefined;
    }
    const bases: readonly ArchetypeBase[] = [
      "group",
      "element",
      "person",
      "softwareSystem",
      "container",
      "component",
      "deploymentNode",
      "infrastructureNode",
    ];
    for (const base of bases) {
      if (lower === base.toLowerCase() || this.build.archetypes.get(base)?.has(lower)) return base;
    }
    return undefined;
  }

  /** `description`, `technology`, `metadata`, `tag`, `tags` inside an archetype block (`ArchetypeParser`). */
  archetypeField(values: Values, context: Context): Outcome {
    const archetype = context.archetype;
    if (archetype === undefined) return undefined;
    const single = (field: string) =>
      new StatementShape(this.build).checkArity(values, context, {
        grammar: `${field} <${field}>`,
        minimum: 2,
        maximum: 2,
      })
        ? values.tokens[1]
        : undefined;
    switch (values.lower) {
      case "description": {
        const value = single("description");
        if (value !== undefined) archetype.description = value;
        return "leaf";
      }
      case "technology": {
        if (
          ![
            "container",
            "component",
            "deploymentNode",
            "infrastructureNode",
            "relationship",
          ].includes(archetype.base)
        ) {
          return undefined;
        }
        const value = single("technology");
        if (value !== undefined) archetype.technology = value;
        return "leaf";
      }
      case "metadata": {
        if (archetype.base !== "element") return undefined;
        const value = single("metadata");
        if (value !== undefined) archetype.metadata = value;
        return "leaf";
      }
      case "tag": {
        const value = single("tag");
        if (value !== undefined) ElementStatements.addTags(archetype.tags, [value]);
        return "leaf";
      }
      case "tags":
        if (
          !new StatementShape(this.build).checkArity(values, context, {
            grammar: "tags <tags> [tags]",
            minimum: 2,
            maximum: Infinity,
          })
        )
          return "leaf";
        for (const tags of values.tokens.slice(1))
          ElementStatements.addTags(archetype.tags, new TagList(tags).tags());
        return "leaf";
      default:
        return undefined;
    }
  }
}
