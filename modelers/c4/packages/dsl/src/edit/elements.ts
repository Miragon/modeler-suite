/*
 * Element operations (SPEC 3.4, 3.5 rules 1-3 and the field rules): creating an element in the
 * current view, writing a field to its effective source, and the identifier refactor of 3.3.
 */
import {
  C4Workspace,
  defaultSize,
  elementLayoutKey,
  isKeyword,
  isValidIdentifier,
  resolveElementStyle,
  deriveIdentifier,
  type ElementId,
  type ElementKind,
  type FieldName,
  type ModelElement,
  type Box,
  type ViewKey,
} from "@miragon/c4-schema-model";
import type { C4Edit, CreatableKind, Statement, TextEdit } from "../types.js";
import type { Draft } from "./draft.js";
import { Identifiers } from "./identifiers.js";
import { Placement, type Written } from "./place.js";
import { IdentifierRename } from "./rename.js";
import { EditRefused } from "./refusal.js";
import { StyleEdits } from "./styles.js";
import { ViewMembershipEdits } from "./viewMembers.js";
import { ViewEdits } from "./views.js";
import { ELEMENT_KEYWORD, DslValue } from "./write.js";

/** Positional slots after the keyword (SPEC 3.5). */
export const ELEMENT_SLOTS: Readonly<Record<ElementKind, Partial<Record<FieldName, number>>>> = {
  person: { name: 1, description: 2, tags: 3 },
  softwareSystem: { name: 1, description: 2, tags: 3 },
  container: { name: 1, description: 2, technology: 3, tags: 4 },
  component: { name: 1, description: 2, technology: 3, tags: 4 },
  custom: { name: 1, metadata: 2, description: 3, tags: 4 },
};

const PLACEHOLDERS: Readonly<Record<CreatableKind, string>> = {
  person: "Person",
  softwareSystem: "Software System",
  container: "Container",
  component: "Component",
};

export const KIND_WORDS: Readonly<Record<ElementKind, string>> = {
  person: "person",
  softwareSystem: "software system",
  container: "container",
  component: "component",
  custom: "element",
};

/** The kinds each view type creates (SPEC 5.1). */
const CREATABLE: Readonly<Record<string, readonly CreatableKind[]>> = {
  systemLandscape: ["person", "softwareSystem"],
  systemContext: ["person", "softwareSystem"],
  container: ["person", "softwareSystem", "container"],
  component: ["person", "softwareSystem", "container", "component"],
};

const PROPERTY_LIKE: ReadonlySet<string> = new Set([
  "description",
  "technology",
  "tags",
  "url",
  "properties",
  "perspectives",
  "docs",
]);

const URL_SCHEMES: ReadonlySet<string> = new Set(["http", "https", "ftp", "file", "jar", "mailto"]);

type CreateElement = Extract<C4Edit, { type: "createElement" }>;

interface NewElement {
  readonly name: string;
  readonly tags: readonly string[];
  readonly parentId: ElementId | undefined;
}

/** What a create wrote, as the result must read it back. */
interface CreatedElement {
  readonly id: ElementId;
  readonly parentId: ElementId | undefined;
  readonly name: string;
  readonly view: ViewKey;
  readonly layoutValue: string | undefined;
}

export class ElementEdits {
  constructor(private readonly draft: Draft) {}

  /**
   * SPEC 3.4 `createElement`: in the current view, with the view's scope as the parent. Without a
   * centre it writes no layout key, and the view places the element beside its first neighbour.
   */
  createElement(edit: CreateElement): void {
    const key = this.draft.context.view;
    const { tags, parentId, name, database } = this.#checkCreation(edit, key);
    new ViewEdits(this.draft).prepareView(key);
    new ViewEdits(this.draft).pin(key);
    if (
      parentId !== undefined &&
      this.draft.sources.elementSite(parentId)?.mode === "hierarchical"
    ) {
      new Identifiers(this.draft).ensureIdentifiers([parentId]);
    }
    const id = this.#writeCreated(edit, { name, tags, parentId });
    const created = this.draft.element(id);
    if (created === undefined)
      EditRefused.refuse("verification-failed", "The new element could not be written.");
    if (database) new StyleEdits(this.draft).addDatabaseStyle();
    const box = this.#createdBox(edit, id);
    if (box !== undefined) {
      new ViewEdits(this.draft).setViewProperties(
        key,
        new Map([[elementLayoutKey(id), new ViewEdits(this.draft).encodeBox(id, box)]]),
      );
    }
    // An append's relationship may bring the element into the view by itself (the `include *` of a
    // system context view takes what its scope connects to), so it is included after that.
    if (edit.connectFrom === undefined) new ViewMembershipEdits(this.draft).includeElement(key, id);
    this.draft.createdElement(id, edit.name === undefined);
    const layoutValue =
      box === undefined ? undefined : new ViewEdits(this.draft).encodeBox(id, box);
    this.#checkReadsBack(edit.kind, { id, parentId, name, view: key, layoutValue });
  }

  #checkCreation(edit: CreateElement, key: ViewKey) {
    const entry = this.draft.view(key);
    if (entry === undefined || !entry.editable) {
      EditRefused.refuse(
        "view-not-editable",
        "This view can't be edited on the canvas. Edit it in the text.",
      );
    }
    if (!(CREATABLE[entry.type] ?? []).includes(edit.kind)) {
      EditRefused.refuse("not-allowed", `A ${KIND_WORDS[edit.kind]} can't be added to this view.`);
    }
    const tags = ElementEdits.checkTags(edit.tags ?? []);
    const parentId = this.#parentInView(edit.kind, key);
    if (
      (edit.kind === "container" || edit.kind === "component") &&
      (parentId === undefined || this.draft.element(parentId) === undefined)
    ) {
      EditRefused.refuse("not-allowed", `A ${KIND_WORDS[edit.kind]} needs a scope in this view.`);
    }
    const database = edit.kind === "container" && tags.includes("Database");
    const name = edit.name ?? this.#placeholderName(edit.kind, parentId, database);
    if (name.trim() === "") EditRefused.refuse("unrepresentable-value", "An element needs a name.");
    ElementEdits.checkValue(name);
    this.checkNameFree(edit.kind, parentId, name);
    return { tags, parentId, name, database };
  }

  /** Writes the defining statement of a new element; returns its id. */
  #writeCreated(edit: CreateElement, element: NewElement): ElementId {
    const { name, tags, parentId } = element;
    const offset =
      parentId === undefined
        ? (new ViewEdits(this.draft).ensureModel().block?.open.end ?? 0)
        : (this.draft.sources.elementSite(parentId)?.definition.range.start ?? 0);
    const mode = this.draft.sources.identifierModeAt(offset);
    const local =
      edit.name === undefined
        ? this.#randomIdentifier(edit.kind, mode, parentId)
        : new Identifiers(this.draft).newIdentifier(name, edit.kind, offset, parentId).local;
    const id = Identifiers.elementIdOf(local, mode, parentId);
    const tagSlot = (ELEMENT_SLOTS[edit.kind].tags ?? 3) - 2;
    const tokens = [
      new DslValue(name).quoted(),
      ...(tags.length > 0
        ? [...Array<string>(tagSlot).fill('""'), new DslValue(tags.join(",")).quoted()]
        : []),
    ];
    const statement = Placement.oneLine(
      `${local} = ${ELEMENT_KEYWORD[edit.kind]} ${tokens.join(" ")}`,
    );
    if (parentId === undefined) {
      const anchor = this.#topLevelAnchor(edit.kind);
      const model = new ViewEdits(this.draft).ensureModel();
      this.draft.apply([
        anchor
          ? new Placement(this.draft).insertAfter(anchor, [statement])
          : new Placement(this.draft).insertFirstChild(model, [statement]),
      ]);
    } else {
      this.draft.apply([this.#childPlacement(parentId, edit.kind, statement)]);
    }
    return id;
  }

  /** The box a create at a centre writes, in the size of the element's style. */
  #createdBox(edit: CreateElement, id: ElementId): Box | undefined {
    const style = resolveElementStyle(
      this.draft.element(id) as ModelElement,
      this.draft.workspace.styles,
    );
    const shape = defaultSize(style.shape);
    const size = edit.size ?? {
      width: style.width ?? shape.width,
      height: style.height ?? shape.height,
    };
    const center = edit.center;
    return center === undefined
      ? undefined
      : { x: center.x - size.width / 2, y: center.y - size.height / 2, ...size };
  }

  #checkReadsBack(kind: CreatableKind, created: CreatedElement): void {
    const { id, parentId, name, view: key, layoutValue } = created;
    const layoutKey = elementLayoutKey(id);
    this.draft.intent.check((after) => {
      const element = after.workspace.elements.find((candidate) => candidate.id === id);
      if (element?.kind !== kind || element.parentId !== parentId || element.name !== name) {
        return `the created element ${id} doesn't read back`;
      }
      const entry = C4Workspace.of(after.workspace).catalog().resolve(key);
      if (
        entry === undefined ||
        !C4Workspace.of(after.workspace).members(entry).elements.includes(id)
      ) {
        return `the created element ${id} isn't in the view ${key}`;
      }
      if (layoutValue === undefined) return undefined;
      const view = after.workspace.views.find((candidate) => candidate.key === key);
      return view?.properties[layoutKey] === layoutValue
        ? undefined
        : `the box of ${id} doesn't read back`;
    });
  }

  /** Whether an opaque text (a script, a bulk expression) may name the identifier. */
  opaqueMention(identifiers: readonly string[], names: readonly string[] = []): number | undefined {
    // In hierarchical mode a statement inside an element's block may name a descendant by its
    // relative key, so every dotted suffix counts too.
    const written = identifiers.flatMap((identifier) =>
      identifier.split(".").map((_, index, parts) => parts.slice(index).join(".")),
    );
    for (const { node, text } of this.draft.sources.opaque()) {
      const lower = text.toLowerCase();
      const named =
        written.some((identifier) => {
          const pattern = new RegExp(
            `(^|[^A-Za-z0-9_.])${ElementEdits.#escapeRegExp(identifier.toLowerCase())}($|[^A-Za-z0-9_])`,
          );
          return pattern.test(lower);
        }) || names.some((name) => name !== "" && text.includes(name));
      if (named) return ElementEdits.lineOf(this.draft.text, node.range.start);
    }
    return undefined;
  }

  /**
   * SPEC 3.3 `renameIdentifier`: the defining token, every reference, every layout key and
   * relationship key in every view; in hierarchical mode the descendants' full keys follow.
   */
  renameIdentifier(id: ElementId, identifier: string): void {
    const element = this.draft.requireElement(id);
    if (!isValidIdentifier(identifier) || identifier.includes(".")) {
      EditRefused.refuse(
        "identifier-invalid",
        `“${identifier}” isn't a valid identifier. Use only letters, digits, “_” and “-”, and don't start with “-”.`,
      );
    }
    if (isKeyword(identifier))
      EditRefused.refuse(
        "identifier-invalid",
        `“${identifier}” is a word of the DSL. Choose another identifier.`,
      );
    const site = this.draft.sources.elementSite(id);
    if (site === undefined)
      EditRefused.refuse("not-allowed", `There is no element ${id} in the model.`);
    const newId = Identifiers.elementIdOf(identifier, site.mode, element.parentId);
    if (newId === id) return;
    if (newId.toLowerCase() !== id.toLowerCase() && !new Identifiers(this.draft).isFree(newId)) {
      EditRefused.refuse(
        "identifier-taken",
        `The identifier “${identifier}” is already in use. Choose another one.`,
      );
    }
    const line = this.opaqueMention([id]);
    if (line !== undefined) {
      EditRefused.refuse(
        "referenced-by-opaque",
        `A script or bulk statement on line ${line} may use ${id}. Edit the text instead.`,
      );
    }
    const renamed = new Map<ElementId, ElementId>([[id, newId]]);
    if (site.mode === "hierarchical") {
      for (const other of this.draft.workspace.elements) {
        if (other.id.startsWith(`${id}.`))
          renamed.set(other.id, `${newId}${other.id.slice(id.length)}`);
      }
    }
    new IdentifierRename(this.draft, renamed).rename(id, site.definition, identifier);
  }

  /**
   * Names are unique per kind at the top level, per system and per container: Structurizr 6.2.4
   * accepts a person and a software system of the same name and refuses two people of one name.
   */
  #namespace(kind: ElementKind, parentId: ElementId | undefined): ModelElement[] {
    return this.draft.workspace.elements.filter(
      (element) => element.parentId === parentId && element.kind === kind,
    );
  }

  #placeholderName(
    kind: CreatableKind,
    parentId: ElementId | undefined,
    database: boolean,
  ): string {
    const base = database ? "Database" : PLACEHOLDERS[kind];
    const names = new Set(this.#namespace(kind, parentId).map((element) => element.name));
    if (!names.has(base)) return base;
    for (let counter = 2; ; counter += 1) {
      if (!names.has(`${base} ${counter}`)) return `${base} ${counter}`;
    }
  }

  checkNameFree(
    kind: ElementKind,
    parentId: ElementId | undefined,
    name: string,
    self?: ElementId,
  ): void {
    const clash = this.#namespace(kind, parentId).find(
      (element) => element.name === name && element.id !== self,
    );
    if (clash === undefined) return;
    const where =
      parentId === undefined ? "" : ` in ${this.draft.element(parentId)?.name ?? parentId}`;
    const article = /^[aeiou]/.test(KIND_WORDS[clash.kind]) ? "An" : "A";
    EditRefused.refuse(
      "name-taken",
      `${article} ${KIND_WORDS[clash.kind]} named ${name} already exists${where}.`,
    );
  }

  static checkTags(tags: readonly string[]): string[] {
    const result: string[] = [];
    for (const tag of tags) {
      const trimmed = tag.trim();
      if (trimmed.includes(","))
        EditRefused.refuse(
          "unrepresentable-value",
          "A tag can't contain a comma: Structurizr splits tags at commas.",
        );
      if (trimmed !== "" && !result.includes(trimmed)) result.push(trimmed);
    }
    return result;
  }

  static checkValue(value: string): void {
    const reason = new DslValue(value).unrepresentable();
    if (reason !== undefined) EditRefused.refuse("unrepresentable-value", reason);
  }

  static checkUrl(url: string): void {
    ElementEdits.checkValue(url);
    if (url.startsWith("{workspace}") || /^\{workspace:\d+\}/.test(url)) return;
    const scheme = /^([a-zA-Z][a-zA-Z0-9+.-]*):\S+$/.exec(url)?.[1]?.toLowerCase();
    if (scheme === undefined || !URL_SCHEMES.has(scheme)) {
      EditRefused.refuse(
        "unrepresentable-value",
        "Structurizr accepts only a full address here, such as https://example.com.",
      );
    }
  }

  /** The element whose block a created container or component goes into (the view decides, SPEC 5.1). */
  #parentInView(kind: CreatableKind, view: ViewKey): ElementId | undefined {
    const entry = this.draft.view(view);
    if (kind === "person" || kind === "softwareSystem" || entry === undefined) return undefined;
    if (kind === "component") return entry.scopeId;
    if (entry.type === "container") return entry.scopeId;
    const scope = entry.scopeId === undefined ? undefined : this.draft.element(entry.scopeId);
    return scope?.parentId;
  }

  #topLevelAnchor(kind: ElementKind): Statement | undefined {
    const model = new ViewEdits(this.draft).ensureModel();
    const children = Placement.codeChildren(model);
    const statements = children.filter((child): child is Statement => child.kind === "statement");
    const definitions = new Map(
      this.draft.workspace.elements
        .filter((element) => element.parentId === undefined)
        .map(
          (element) => [this.draft.sources.elementSite(element.id)?.definition, element] as const,
        ),
    );
    const sameFamily = statements
      .filter((statement) => definitions.get(statement)?.kind === kind)
      .at(-1);
    if (sameFamily) return sameFamily;
    const elementOrGroup = statements
      .filter(
        (statement) =>
          definitions.has(statement) || this.draft.sources.roleOf(statement) === "group",
      )
      .at(-1);
    if (elementOrGroup) return elementOrGroup;
    return statements
      .filter((statement) => {
        const role = this.draft.sources.roleOf(statement);
        return (
          role === "identifiers" ||
          role === "impliedRelationships" ||
          role === "archetypes" ||
          role === "properties"
        );
      })
      .at(-1);
  }

  /** Inside the parent's defining block (rules 2 and 3), or an `!element` re-open right after it. */
  #childPlacement(parentId: ElementId, kind: ElementKind, statement: Written): TextEdit {
    const site = this.draft.sources.elementSite(parentId);
    if (site === undefined)
      EditRefused.refuse("not-allowed", `There is no element ${parentId} in the model.`);
    const definition = site.definition;
    if (definition.block === undefined && !Placement.canOpenInPlace(definition)) {
      return this.#reopenAfter(parentId, definition, [statement]);
    }
    if (definition.block === undefined)
      return new Placement(this.draft).addChildren(definition, [statement], "first") as TextEdit;
    const children = Placement.codeChildren(definition).filter(
      (child): child is Statement => child.kind === "statement",
    );
    const kindOf = (child: Statement) =>
      this.draft.workspace.elements.find(
        (element) => this.draft.sources.elementSite(element.id)?.definition === child,
      )?.kind;
    const groupHolds = (group: Statement) =>
      Placement.codeChildren(group).some(
        (child) => child.kind === "statement" && kindOf(child) === kind,
      );
    const siblings = children
      .filter(
        (child) =>
          kindOf(child) === kind ||
          (this.draft.sources.roleOf(child) === "group" && groupHolds(child)),
      )
      .at(-1);
    const propertyLike = children
      .filter((child) => PROPERTY_LIKE.has(this.draft.sources.roleOf(child) ?? ""))
      .at(-1);
    const anchor = siblings ?? propertyLike;
    return anchor
      ? new Placement(this.draft).insertAfter(anchor, [statement])
      : new Placement(this.draft).insertFirstChild(definition, [statement]);
  }

  /** `!element <ref> { … }` right after a definition that can't gain a block (SPEC 3.5). */
  #reopenAfter(id: ElementId, definition: Statement, children: readonly Written[]): TextEdit {
    return new Placement(this.draft).insertAfter(definition, [
      Placement.block(`!element ${id}`, children),
    ]);
  }

  /** A child statement of an element: in its block, opened in place, or in an `!element` re-open. */
  addElementChild(id: ElementId, statement: Written): void {
    new Identifiers(this.draft).ensureIdentifiers([id]);
    const site = this.draft.sources.elementSite(id);
    if (site === undefined)
      EditRefused.refuse("not-allowed", `There is no element ${id} in the model.`);
    const definition = site.definition;
    const edit =
      definition.block === undefined && !Placement.canOpenInPlace(definition)
        ? this.#reopenAfter(id, definition, [statement])
        : (new Placement(this.draft).addChildren(definition, [statement], "last") as TextEdit);
    this.draft.apply([edit]);
  }

  #randomIdentifier(
    kind: CreatableKind,
    mode: "flat" | "hierarchical",
    parentId: ElementId | undefined,
  ): string {
    for (let attempt = 0; attempt < 32; attempt += 1) {
      const local = `${kind}_${this.draft.context.random()}`;
      if (new Identifiers(this.draft).isFree(Identifiers.elementIdOf(local, mode, parentId)))
        return local;
    }
    return deriveIdentifier(
      `${kind}_${this.draft.context.random()}`,
      kind,
      new Identifiers(this.draft).identifierRegister(),
      mode,
      parentId,
    );
  }

  static lineOf(text: string, offset: number): number {
    let line = 1;
    for (
      let index = text.indexOf("\n");
      index !== -1 && index < offset;
      index = text.indexOf("\n", index + 1)
    )
      line += 1;
    return line;
  }

  static #escapeRegExp(text: string): string {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
}
