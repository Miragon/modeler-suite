/*
 * Elements, groups, re-opens and their field statements, as the reference parser's element
 * parsers read them (R-DSL §5, §7, §8.4, §9): positional slots after the keyword, archetype
 * defaults under them, `description` / `technology` / `tag(s)` / `url` children and `!element`
 * re-opens over them, the last writer winning.
 */
import type { ElementKind, FieldName } from "@miragon/c4-schema-model";
import { Characters } from "../syntax/index.js";
import type { Statement } from "../types.js";
import {
  ELEMENT_KEYWORDS,
  type ArchetypeBase,
  type ArchetypeRecord,
  type Context,
  ParentContext,
} from "./context.js";
import { StatementShape, type Outcome } from "./outcome.js";
import { type ElementRecord, type FieldWrite, type GroupRecord, FieldWrites } from "./records.js";
import type { Build } from "./state.js";
import type { Values } from "./sites.js";
import { TagList } from "./values.js";

const FIELDS: readonly FieldName[] = [
  "name",
  "description",
  "technology",
  "metadata",
  "tags",
  "url",
];

/** Positional slots after the keyword (SPEC 3.5). */
const SLOTS: Readonly<Record<ElementKind, Partial<Record<FieldName, number>>>> = {
  person: { name: 1, description: 2, tags: 3 },
  softwareSystem: { name: 1, description: 2, tags: 3 },
  container: { name: 1, description: 2, technology: 3, tags: 4 },
  component: { name: 1, description: 2, technology: 3, tags: 4 },
  custom: { name: 1, metadata: 2, description: 3, tags: 4 },
};

const GRAMMARS: Readonly<Record<ElementKind, string>> = {
  person: "person <name> [description] [tags]",
  softwareSystem: "softwareSystem <name> [description] [tags]",
  container: "container <name> [description] [technology] [tags]",
  component: "component <name> [description] [technology] [tags]",
  custom: "element <name> [metadata] [description] [tags]",
};

const KIND_WORDS: Readonly<Record<ElementKind, string>> = {
  person: "person",
  softwareSystem: "software system",
  container: "container",
  component: "component",
  custom: "element",
};

/** The context kind an element of each kind is defined in, and the parent kind it needs. */
const PARENT_KIND: Readonly<Record<ElementKind, ElementKind | undefined>> = {
  person: undefined,
  softwareSystem: undefined,
  custom: undefined,
  container: "softwareSystem",
  component: "container",
};

const URL_PROTOCOLS: ReadonlySet<string> = new Set([
  "http",
  "https",
  "ftp",
  "file",
  "jar",
  "mailto",
]);

interface NewElement {
  readonly kind: ElementKind;
  readonly parent: ElementRecord | undefined;
  readonly identifier: string | undefined;
  readonly archetype: string | undefined;
}

export class ElementStatements {
  constructor(private readonly build: Build) {}

  archetypeOf(base: ArchetypeBase, keyword: string): ArchetypeRecord | undefined {
    return this.build.archetypes.get(base)?.get(keyword.toLowerCase());
  }

  /** The element kind a keyword or an element archetype's name creates. */
  elementKeyword(
    keyword: string,
  ): { readonly kind: ElementKind; readonly archetype: ArchetypeRecord | undefined } | undefined {
    const lower = keyword.toLowerCase();
    const order: readonly [ElementKind, ArchetypeBase][] = [
      ["custom", "element"],
      ["person", "person"],
      ["softwareSystem", "softwareSystem"],
      ["container", "container"],
      ["component", "component"],
    ];
    for (const [kind, base] of order) {
      const named = ELEMENT_KEYWORDS[lower] === kind;
      const archetype = this.archetypeOf(base, named ? base : lower);
      if (named) return { kind, archetype };
      if (archetype) return { kind, archetype };
    }
    return undefined;
  }

  createElement(
    values: Values,
    context: Context,
    kind: ElementKind,
    archetype: ArchetypeRecord | undefined,
  ): Outcome {
    const statement = values.statement;
    const slots = SLOTS[kind];
    new StatementShape(this.build).checkArity(values, context, {
      grammar: GRAMMARS[kind],
      minimum: 2,
      maximum: (slots.tags ?? 3) + 1,
    });
    const parent = PARENT_KIND[kind] === undefined ? undefined : context.element;
    const identifier = values.assignee;
    const record = this.#newElement(statement, {
      kind,
      parent,
      identifier,
      archetype: archetype?.name,
    });
    ElementStatements.#applyArchetype(record, archetype, statement);
    ElementStatements.#applyPositional(values, record);
    if (identifier !== undefined) {
      this.build.registerKey(record.registerKey, record, values, context);
    }
    ElementStatements.#checkName(this.build, values, record);
    if (context.group) ElementStatements.#joinGroup(record, context.group);
    this.build.addElement(record);
    this.build.role(statement, "element");
    return ElementStatements.#elementContext(record, false);
  }

  /**
   * `ModelItem.setUrl`: empty clears it, `{workspace}` links stay, anything else must be a URL
   * Java can open; Structurizr refuses the rest.
   */
  checkedUrl(values: Values, context: Context): string | undefined {
    const url = values.tokens[1] ?? "";
    if (url === "") return undefined;
    if (url.startsWith("{workspace}") || /^\{workspace:\d+\}/.test(url)) return url;
    const scheme = /^([a-zA-Z][a-zA-Z0-9+.-]*):\S+$/.exec(url)?.[1]?.toLowerCase();
    if (scheme === undefined || !URL_PROTOCOLS.has(scheme)) {
      this.build.incompatible(
        values,
        context,
        `Structurizr refuses “${url}” as a URL. Write a full address, such as https://example.com.`,
        { code: "invalid-statement", token: 1 },
      );
    }
    return url;
  }

  /** `tag`, `tags`, `description`, `technology`, `url`, `metadata` inside an element block. */
  elementField(values: Values, context: Context): Outcome {
    const record = context.element;
    if (record === undefined || context.group !== undefined) return undefined;
    const field = ElementStatements.#fieldOfStatement(values.lower, record.kind);
    if (field === undefined) return undefined;
    const statement = values.statement;
    this.build.role(statement, field);
    const form = context.reopened ? "reopen" : "statement";
    if (field === "tags") {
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
    }
    if (
      !new StatementShape(this.build).checkArity(values, context, {
        grammar: `${values.keyword} <${field}>`,
        minimum: 2,
        maximum: 2,
      })
    )
      return "leaf";
    const value = field === "url" ? this.checkedUrl(values, context) : values.tokens[1];
    ElementStatements.#writeField(record, field, value ?? "", {
      form,
      statement,
      token: 1,
      substituted: values.substituted[1] === true,
    });
    return "leaf";
  }

  /** `group <name>` inside a component: a property, no block (R-DSL §5). */
  componentGroup(values: Values, context: Context): Outcome {
    const record = context.element;
    if (record === undefined) return "leaf";
    this.build.role(values.statement, "groupProperty");
    if (
      !new StatementShape(this.build).checkArity(values, context, {
        grammar: "group <name>",
        minimum: 2,
        maximum: 2,
      })
    )
      return "leaf";
    const name = values.tokens[1] ?? "";
    if (record.group !== undefined && record.group !== "") {
      const separator = this.build.modelProperties.get("structurizr.groupSeparator") ?? "";
      if (separator === "") {
        this.build.incompatible(
          values,
          context,
          "Structurizr nests groups only when the model sets “structurizr.groupSeparator”. Add it to the model's properties.",
        );
      }
      record.group = `${record.group}${separator === "" ? "/" : separator}${name}`;
    } else {
      record.group = name;
    }
    ElementStatements.#propertyGroup(this.build, record);
    return "leaf";
  }

  /** `!element <identifier|canonical name>` (R-DSL §8.4). */
  reopenElement(values: Values, context: Context): Outcome {
    const statement = values.statement;
    this.build.role(statement, "elementReopen");
    if (values.assignee !== undefined) {
      this.build.incompatible(
        values,
        context,
        "Structurizr 6.2.4 refuses an identifier on “!element”: the element already has one. Remove the assignment.",
      );
    }
    if (
      !new StatementShape(this.build).checkArity(values, context, {
        grammar: "!element <identifier|canonical name>",
        minimum: 2,
        maximum: 2,
      })
    ) {
      return new ParentContext(context).child("unresolved");
    }
    const reference = values.tokens[1] ?? "";
    const found = ElementStatements.#findElement(this.build, reference, context);
    if (found === undefined) {
      if (
        !reference.includes("://") ||
        /^(Person|SoftwareSystem|Container|Component|Custom):\/\//.test(reference)
      ) {
        this.build.unresolved(
          values,
          context,
          1,
          `Nothing in the model is identified by “${reference}”, so Structurizr can't re-open it. Check the identifier, or define the element above.`,
        );
      }
      return new ParentContext(context).child("unresolved");
    }
    if (found.type !== "element") return new ParentContext(context).child("unresolved");
    found.reopens.push(statement);
    this.build.addReference({
      statement,
      token: 1,
      kind: "reopen",
      written: reference,
      exact: true,
      relativeTo: undefined,
      target: found,
    });
    if (context.group && found.kind !== "custom") found.group = context.group.path;
    return ElementStatements.#elementContext(found, true);
  }

  /** `person`, `softwareSystem`, `element` in the model, `container` in a system, `component` in a container. */
  static definesHere(kind: ElementKind, context: Context): boolean {
    const parentKind = PARENT_KIND[kind];
    if (parentKind === undefined) return context.kind === "model";
    return context.kind === "element" && context.element?.kind === parentKind;
  }

  static invalidIdentifier(identifier: string): string {
    return `“${identifier}” isn't a valid identifier. Use only letters, digits, “_” and “-”, and don't start with “-”.`;
  }

  #newElement(statement: Statement, element: NewElement): ElementRecord {
    const { kind, parent, identifier, archetype } = element;
    const anonymous = identifier === undefined;
    const local = identifier?.toLowerCase() ?? this.build.anonymousKey();
    const registerKey =
      this.build.mode === "hierarchical" && parent !== undefined && !anonymous
        ? `${parent.registerKey}.${local}`
        : local;
    return {
      type: "element",
      order: this.build.elements.length,
      kind,
      identifier,
      mode: this.build.mode,
      parent,
      registerKey,
      anonymous,
      archetype,
      definition: statement,
      reopens: [],
      name: "",
      description: "",
      technology: "",
      metadata: "",
      archetypeTags: [],
      ownTags: [],
      url: undefined,
      properties: new Map(),
      group: undefined,
      writes: new FieldWrites(FIELDS).empty(),
      tagSources: 0,
      id: identifier ?? "",
    };
  }

  static #applyArchetype(
    record: ElementRecord,
    archetype: ArchetypeRecord | undefined,
    statement: Statement,
  ): void {
    if (archetype === undefined) return;
    const write = (field: FieldName) =>
      record.writes[field].push({
        form: "archetype",
        statement,
        token: undefined,
        substituted: false,
      });
    if (archetype.description !== "") {
      record.description = archetype.description;
      write("description");
    }
    if (
      archetype.technology !== "" &&
      (record.kind === "container" || record.kind === "component")
    ) {
      record.technology = archetype.technology;
      write("technology");
    }
    if (archetype.metadata !== "" && record.kind === "custom") {
      record.metadata = archetype.metadata;
      write("metadata");
    }
    if (archetype.tags.length > 0) {
      ElementStatements.addTags(record.archetypeTags, archetype.tags);
      write("tags");
    }
    for (const [name, value] of archetype.properties) record.properties.set(name, value);
  }

  static #applyPositional(values: Values, record: ElementRecord): void {
    const slots = SLOTS[record.kind];
    for (const field of FIELDS) {
      const token = slots[field];
      const value = token === undefined ? undefined : values.tokens[token];
      if (token === undefined || value === undefined) continue;
      ElementStatements.#writeField(record, field, value, {
        form: "positional",
        statement: values.statement,
        token,
        substituted: values.substituted[token] === true,
      });
    }
  }

  /** Sets a field and records where it came from; tags add to the own tags. */
  static #writeField(
    record: ElementRecord,
    field: FieldName,
    value: string,
    write: FieldWrite,
  ): void {
    record.writes[field].push(write);
    switch (field) {
      case "name":
        record.name = value;
        return;
      case "description":
        record.description = value;
        return;
      case "technology":
        record.technology = value;
        return;
      case "metadata":
        record.metadata = value;
        return;
      case "url":
        record.url = value === "" ? undefined : value;
        return;
      case "tags":
        record.tagSources += 1;
        ElementStatements.addTags(record.ownTags, new TagList(value).tags());
    }
  }

  static addTags(into: string[], tags: readonly string[]): void {
    for (const tag of tags) {
      const trimmed = new Characters(tag).javaTrim();
      if (!into.includes(trimmed)) into.push(trimmed);
    }
  }

  /** Names are required, and unique per kind at the top level, per system and per container. */
  static #checkName(build: Build, values: Values, record: ElementRecord): void {
    const elementId = build.elementId(record);
    const range = build.tokenRange(values.statement, 1);
    if (new Characters(record.name).javaTrim() === "") {
      build.report.incompatible({
        code: "invalid-statement",
        message: `Structurizr needs a name for every ${KIND_WORDS[record.kind]}. Write one in quotes after “${values.keyword}”.`,
        range,
        anchor: () => `element:${record.id}`,
        elementId,
      });
      return;
    }
    const scope = `${record.kind}\u0000${record.parent?.order ?? ""}\u0000${record.name}`;
    if (build.claimName(scope)) return;
    const where = record.parent === undefined ? "" : ` in ${record.parent.name}`;
    build.report.incompatible({
      code: "duplicate-name",
      message: `A ${KIND_WORDS[record.kind]} named ${record.name} already exists${where}, so Structurizr refuses this one. Rename one of them.`,
      range,
      anchor: () => `element:${record.id}`,
      elementId,
    });
  }

  /**
   * `ElementGroup.addElement`, which adds to the outer groups too. `CustomElementParser` only sets
   * the group name, so a custom element is drawn in the frame but never named by the group.
   */
  static #joinGroup(record: ElementRecord, group: GroupRecord): void {
    record.group = group.path;
    if (record.kind === "custom") return;
    for (let current: GroupRecord | undefined = group; current; current = current.outer) {
      current.members.push(record);
    }
  }

  static #elementContext(record: ElementRecord, reopened: boolean): Context {
    return {
      kind: "element",
      element: record,
      reopened,
      anchor: () => `${record.id} `,
    };
  }

  static #fieldOfStatement(
    lower: string,
    kind: ElementKind,
  ): "tags" | "description" | "url" | "technology" | undefined {
    switch (lower) {
      case "tag":
      case "tags":
        return "tags";
      case "description":
        return "description";
      case "url":
        return "url";
      case "technology":
        return kind === "container" || kind === "component" ? "technology" : undefined;
      default:
        return undefined;
    }
  }

  /**
   * A component's `group` property names no group block, but the view draws a frame for it: one
   * group definition per level of the path, in the component's container.
   */
  static #propertyGroup(build: Build, record: ElementRecord): void {
    const path = record.group ?? "";
    const separator = build.modelProperties.get("structurizr.groupSeparator") ?? "";
    const names = separator === "" ? [path] : path.split(separator);
    let outer: GroupRecord | undefined;
    let prefix = "";
    names.forEach((name, index) => {
      prefix = index === 0 ? name : `${prefix}${separator}${name}`;
      const existing = build.groups.find(
        (group) => group.parent === record.parent && group.path === prefix,
      );
      const group: GroupRecord = existing ?? {
        type: "group",
        name,
        identifier: undefined,
        hierarchical: false,
        path: prefix,
        parent: record.parent,
        outer,
        statement: undefined,
        members: [],
      };
      if (!existing) build.addGroup(group);
      if (index === names.length - 1 && !group.members.includes(record)) group.members.push(record);
      outer = group;
    });
  }

  /** Canonical names (`CanonicalNameGenerator`): `.` and `/` removed from every name. */
  static #canonicalName(record: ElementRecord): string {
    const format = (name: string) => name.replaceAll(".", "").replaceAll("/", "");
    const chain: string[] = [];
    for (let current: ElementRecord | undefined = record; current; current = current.parent) {
      chain.unshift(format(current.name));
    }
    const prefix = {
      person: "Person://",
      softwareSystem: "SoftwareSystem://",
      container: "Container://",
      component: "Component://",
      custom: "Custom://",
    }[record.kind];
    return `${prefix}${chain.join(".")}`;
  }

  static #findElement(build: Build, reference: string, context: Context) {
    if (reference.includes("://")) {
      return build.elements.find(
        (record) => ElementStatements.#canonicalName(record) === reference,
      );
    }
    return build.lookup(reference, context)?.target;
  }
}
