/*
 * Relationship operations (SPEC 3.4, 3.5 rule 4): a new relationship at model level after both
 * definitions, at the end of the relationship run and ahead of the deployment environments, and
 * edits of a relationship's description, technology, tags and URL in their effective sources.
 */
import { deriveIdentifier, type ElementId, type Relationship } from "@miragon/c4-schema-model";
import type { C4Edit, ParseResult, RawBlock, RelationshipFields, Statement } from "../types.js";
import { parseWorkspace } from "../parse.js";
import type { Draft } from "./draft.js";
import { ElementEdits } from "./elements.js";
import { Identifiers } from "./identifiers.js";
import { Placement } from "./place.js";
import { EditRefused } from "./refusal.js";
import { TextEdits } from "./textEdits.js";
import { ViewEdits } from "./views.js";
import { DslValue } from "./write.js";

type RelationshipField = keyof RelationshipFields;

const POSITIONAL_OFFSET: Readonly<Partial<Record<RelationshipField, number>>> = {
  description: 0,
  technology: 1,
  tags: 2,
};

export class RelationshipEdits {
  constructor(private readonly draft: Draft) {}

  /** SPEC 3.4 `createRelationship`, placed by rule 4 of 3.5. */
  createRelationship(edit: Extract<C4Edit, { type: "createRelationship" }>): void {
    const source = this.draft.requireElement(edit.sourceId);
    const destination = this.draft.requireElement(edit.destinationId);
    if (source.id === destination.id)
      EditRefused.refuse("not-allowed", "An element can't have a relationship to itself.");
    if (
      this.#ancestors(source.id).includes(destination.id) ||
      this.#ancestors(destination.id).includes(source.id)
    ) {
      EditRefused.refuse(
        "not-allowed",
        "Structurizr refuses a relationship between an element and its parent or child.",
      );
    }
    const description = edit.description ?? "";
    const technology = edit.technology ?? "";
    for (const value of [description, technology]) {
      const reason = new DslValue(value).unrepresentable();
      if (reason !== undefined) EditRefused.refuse("unrepresentable-value", reason);
    }
    const existing = this.draft.workspace.relationships.find(
      (relationship) =>
        relationship.sourceId === source.id &&
        relationship.destinationId === destination.id &&
        relationship.description === description,
    );
    if (existing !== undefined)
      EditRefused.refuse("relationship-exists", RelationshipEdits.#existsMessage(existing));
    const view = this.draft.context.view;
    const entry = this.draft.view(view);
    if (entry === undefined || !entry.editable) {
      EditRefused.refuse(
        "view-not-editable",
        "This view can't be edited on the canvas. Edit it in the text.",
      );
    }
    new ViewEdits(this.draft).prepareView(view);
    new ViewEdits(this.draft).pin(view);
    new Identifiers(this.draft).ensureIdentifiers([source.id, destination.id]);
    const unnamedPair = this.draft.workspace.relationships.some(
      (relationship) =>
        !relationship.implied &&
        relationship.identifier === undefined &&
        relationship.sourceId === source.id &&
        relationship.destinationId === destination.id,
    );
    const identifier = unnamedPair
      ? deriveIdentifier(
          `${source.id} to ${destination.id}`,
          "custom",
          new Identifiers(this.draft).identifierRegister(),
          "flat",
        )
      : undefined;
    const values = [
      ...(description !== "" || technology !== "" ? [new DslValue(description).quoted()] : []),
      ...(technology !== "" ? [new DslValue(technology).quoted()] : []),
    ];
    const text = [
      ...(identifier === undefined ? [] : [`${identifier} =`]),
      source.id,
      "->",
      destination.id,
      ...values,
    ].join(" ");
    const anchor = this.#placeAfter(source.id, destination.id);
    const before = this.draft.parse;
    this.draft.apply([new Placement(this.draft).insertAfter(anchor, [Placement.oneLine(text)])]);
    const created = this.draft.workspace.relationships.find((relationship) =>
      identifier === undefined
        ? !relationship.implied && relationship.key === `${source.id}->${destination.id}`
        : relationship.identifier === identifier,
    );
    if (created === undefined) {
      this.#refuseDuplicate(before, source.id, destination.id);
      EditRefused.refuse("verification-failed", "The new relationship could not be written.");
    }
    this.draft.createdRelationship(created.canvasKey);
    const canvasKey = created.canvasKey;
    this.draft.intent.check((after) => {
      const relationship = after.workspace.relationships.find(
        (candidate) => candidate.canvasKey === canvasKey,
      );
      const resolves =
        relationship !== undefined &&
        !relationship.implied &&
        relationship.sourceId === source.id &&
        relationship.destinationId === destination.id &&
        (description === "" || relationship.description === description) &&
        (technology === "" || relationship.technology === technology);
      return resolves ? undefined : `the created relationship ${canvasKey} doesn't resolve`;
    });
  }
  /** Rule 4 of SPEC 3.5: after both ends and the model's relationships, before the deployment. */
  #placeAfter(sourceId: ElementId, destinationId: ElementId): Statement | RawBlock {
    const model = new ViewEdits(this.draft).ensureModel();
    const children = Placement.codeChildren(model);
    const definitionOf = (id: ElementId) => this.draft.sources.elementSite(id)?.definition;
    const sourceTop = this.#topIndex(model, children, definitionOf(sourceId) as Statement);
    const destinationTop = this.#topIndex(
      model,
      children,
      definitionOf(destinationId) as Statement,
    );
    const environment = children.findIndex(
      (child) =>
        child.kind === "statement" && this.draft.sources.roleOf(child) === "deploymentEnvironment",
    );
    const deployment = environment === -1 ? Number.POSITIVE_INFINITY : environment;
    let run = -1;
    children.forEach((child, index) => {
      if (
        index < deployment &&
        child.kind === "statement" &&
        this.draft.sources.roleOf(child) === "relationship"
      )
        run = index;
    });
    const anchor = children[Math.max(sourceTop, destinationTop, run)];
    if (anchor === undefined)
      EditRefused.refuse("verification-failed", "There is no place for the relationship.");
    if (sourceTop > deployment || destinationTop > deployment)
      this.draft.notice("relationship-after-deployment");
    return anchor;
  }

  /** SPEC 3.4 `updateRelationship` (`key` is the canvas key). */
  updateRelationship(edit: Extract<C4Edit, { type: "updateRelationship" }>): void {
    const relationship = this.draft.relationship(edit.key);
    if (relationship === undefined)
      EditRefused.refuse("not-allowed", "There is no such relationship in the model.");
    if (relationship.implied) {
      EditRefused.refuse(
        "not-allowed",
        "An implied relationship comes from another one. Edit that relationship instead.",
      );
    }
    const changes = new Map<RelationshipField, string>();
    const { description, technology, tags, url } = edit.fields;
    if (description !== undefined && description !== relationship.description)
      changes.set("description", description);
    if (technology !== undefined && technology !== relationship.technology)
      changes.set("technology", technology);
    if (tags !== undefined) {
      const cleaned = [...new Set(tags.map((tag) => tag.trim()).filter((tag) => tag !== ""))];
      if (cleaned.some((tag) => tag.includes(","))) {
        EditRefused.refuse(
          "unrepresentable-value",
          "A tag can't contain a comma: Structurizr splits tags at commas.",
        );
      }
      if (cleaned.join(",") !== RelationshipEdits.#relationshipValue(relationship, "tags"))
        changes.set("tags", cleaned.join(","));
    }
    if (url !== undefined && (url ?? "") !== (relationship.url ?? ""))
      changes.set("url", url ?? "");
    if (changes.size === 0) return;
    for (const [field, value] of changes) {
      const source = relationship.fields[field];
      if (relationship.bulk || !source.editable) {
        EditRefused.refuse(
          "field-not-editable",
          "This relationship is set by a statement the canvas can't edit. Edit the text instead.",
        );
      }
      const reason = new DslValue(value).unrepresentable();
      if (reason !== undefined) EditRefused.refuse("unrepresentable-value", reason);
      if (field === "url" && value !== "") ElementEdits.checkUrl(value);
    }
    const newDescription = changes.get("description");
    if (newDescription !== undefined) {
      const clash = this.draft.workspace.relationships.find(
        (other) =>
          other.canvasKey !== relationship.canvasKey &&
          other.sourceId === relationship.sourceId &&
          other.destinationId === relationship.destinationId &&
          other.description === newDescription,
      );
      if (clash !== undefined)
        EditRefused.refuse("relationship-exists", RelationshipEdits.#existsMessage(clash));
    }
    let canvasKey = edit.key;
    for (const [field, value] of changes)
      canvasKey = this.#writeRelationshipField(canvasKey, field, value);
  }

  #ancestors(id: ElementId): ElementId[] {
    const result: ElementId[] = [];
    for (
      let current = this.draft.element(id)?.parentId;
      current !== undefined;
      current = this.draft.element(current)?.parentId
    ) {
      result.push(current);
    }
    return result;
  }

  static #existsMessage(existing: Relationship): string {
    if (existing.implied)
      return "An implied relationship already connects these. Give the new one a description.";
    return existing.description === ""
      ? "These are already connected by a relationship without a description."
      : "These are already connected by a relationship with this description.";
  }

  /** The index in the model's top-level children of the node that holds a statement. */
  #topIndex(model: Statement, children: readonly unknown[], statement: Statement): number {
    let node: Statement | undefined = statement;
    while (node !== undefined && this.draft.sources.parentOf(node) !== model)
      node = this.draft.sources.parentOf(node);
    return node === undefined ? -1 : children.indexOf(node);
  }

  /**
   * A relationship archetype's default description can make the written statement a duplicate
   * that Structurizr refuses ("already exists"); the builder then reports it instead of creating it.
   */
  #refuseDuplicate(before: ParseResult, sourceId: ElementId, destinationId: ElementId): void {
    const count = (parse: ParseResult) =>
      parse.diagnostics.filter((diagnostic) => diagnostic.code === "relationship-exists").length;
    if (count(this.draft.parse) <= count(before)) return;
    const pair = this.draft.workspace.relationships.filter(
      (relationship) =>
        relationship.sourceId === sourceId && relationship.destinationId === destinationId,
    );
    const existing = pair.find((relationship) => relationship.implied) ?? pair[0];
    EditRefused.refuse(
      "relationship-exists",
      existing === undefined
        ? "These are already connected by a relationship with this description."
        : RelationshipEdits.#existsMessage(existing),
    );
  }

  static #relationshipValue(relationship: Relationship, field: RelationshipField): string {
    if (field === "tags")
      return relationship.tags.filter((tag) => tag !== "Relationship").join(",");
    if (field === "url") return relationship.url ?? "";
    return relationship[field];
  }

  /** A `tags`, `url` or other field statement of the relationship's block: rewritten, or removed for "". */
  #writeFieldStatement(statement: Statement, field: RelationshipField, value: string): void {
    if (value === "") this.draft.apply(Placement.removals(this.draft.text, [statement]));
    else if (field === "tags") {
      const first = statement.tokens[1];
      const last = statement.tokens.at(-1);
      if (first === undefined || last === undefined)
        EditRefused.refuse("verification-failed", "The tags statement is empty.");
      this.draft.apply([
        { start: first.range.start, end: last.range.end, insert: new DslValue(value).quoted() },
      ]);
    } else new ViewEdits(this.draft).writeValueToken(statement, 1, value);
  }

  /** Writes one field where it is effective; returns the relationship's canvas key afterwards. */
  #writeRelationshipField(key: string, field: RelationshipField, value: string): string {
    let canvasKey = key;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const relationship = this.draft.relationship(canvasKey);
      const site = this.draft.sources.relationshipSite(canvasKey);
      if (relationship === undefined || site === undefined)
        EditRefused.refuse("verification-failed", "The relationship's statement is missing.");
      if (RelationshipEdits.#relationshipValue(relationship, field) === value) return canvasKey;
      const source = relationship.fields[field];
      const statement = this.draft.sources.statementAt(source.statement);
      const firstSlot = site.form === "explicit" ? 3 : 2;
      const offset = POSITIONAL_OFFSET[field];
      if (source.form === "positional" && statement !== undefined && source.token !== undefined) {
        if (value === "")
          this.#clearRelationshipPositional(canvasKey, field, statement, source.token);
        else new ViewEdits(this.draft).writeValueToken(statement, source.token, value);
        continue;
      }
      if ((source.form === "statement" || source.form === "reopen") && statement !== undefined) {
        this.#writeFieldStatement(statement, field, value);
        continue;
      }
      if (value === "" && source.form === "absent") return canvasKey;
      if (field === "url" || offset === undefined) {
        canvasKey = this.#addRelationshipChild(
          canvasKey,
          `${field} ${new DslValue(value).quoted()}`,
        );
        continue;
      }
      const tokens = site.statement.tokens;
      const slot = firstSlot + offset;
      if (tokens[slot] !== undefined) {
        new ViewEdits(this.draft).writeValueToken(site.statement, slot, value);
        continue;
      }
      const last = tokens.at(-1);
      if (last === undefined || last.textBlock) {
        if (field === "tags") {
          canvasKey = this.#addRelationshipChild(canvasKey, `tags ${new DslValue(value).quoted()}`);
          continue;
        }
        EditRefused.refuse(
          "not-allowed",
          "This field can't be written after a text block. Edit the text instead.",
        );
      }
      const fieldAt = (position: number) =>
        (Object.keys(POSITIONAL_OFFSET) as RelationshipField[]).find(
          (name) => firstSlot + (POSITIONAL_OFFSET[name] ?? 0) === position,
        );
      const placeholders = Array.from({ length: slot - tokens.length }, (_, index) => {
        const skipped = fieldAt(tokens.length + index);
        return skipped !== undefined && relationship.fields[skipped].form === "archetype"
          ? new DslValue(RelationshipEdits.#relationshipValue(relationship, skipped)).quoted()
          : '""';
      });
      this.draft.apply([
        {
          start: last.range.end,
          end: last.range.end,
          insert: ` ${[...placeholders, new DslValue(value).quoted()].join(" ")}`,
        },
      ]);
    }
    const relationship = this.draft.relationship(canvasKey);
    if (
      relationship === undefined ||
      RelationshipEdits.#relationshipValue(relationship, field) !== value
    ) {
      EditRefused.refuse(
        "field-not-editable",
        "This value comes from a default that can't be changed here. Edit the text instead.",
      );
    }
    return canvasKey;
  }

  /**
   * The last positional goes with the trailing `""` placeholders before it, except those that
   * keep an archetype default away (removing them would change that field).
   */
  #clearRelationshipPositional(
    canvasKey: string,
    field: RelationshipField,
    statement: Statement,
    index: number,
  ): void {
    const firstSlot = this.draft.sources.relationshipSite(canvasKey)?.form === "explicit" ? 3 : 2;
    const tokens = statement.tokens;
    const token = tokens[index];
    if (token === undefined) return;
    if (index !== tokens.length - 1) {
      this.draft.apply([Placement.replaceToken(token, '""')]);
      return;
    }
    let first = index;
    while (first > firstSlot && tokens[first - 1]?.raw === '""') first -= 1;
    const removal = (from: number) => ({
      start: Placement.removeToken(this.draft.text, tokens[from] ?? token).start,
      end: token.range.end,
      insert: "",
    });
    const before = this.draft.relationship(canvasKey);
    const others = (["description", "technology", "tags"] as const).filter(
      (name) => name !== field,
    );
    for (let candidate = first; candidate < index; candidate += 1) {
      const edit = removal(candidate);
      const after = parseWorkspace(
        new TextEdits(this.draft.text).apply([edit]),
      ).workspace.relationships.find((relationship) => relationship.canvasKey === canvasKey);
      const kept =
        before !== undefined &&
        after !== undefined &&
        others.every(
          (name) =>
            RelationshipEdits.#relationshipValue(after, name) ===
            RelationshipEdits.#relationshipValue(before, name),
        );
      if (kept) {
        this.draft.apply([edit]);
        return;
      }
    }
    this.draft.apply([removal(index)]);
  }

  /**
   * A child statement of a relationship: in its block, opened in place, or an `!relationship`
   * re-open, which names an unnamed relationship first; returns its canvas key afterwards.
   */
  #addRelationshipChild(canvasKey: string, line: string): string {
    const site = this.draft.sources.relationshipSite(canvasKey);
    if (site === undefined)
      EditRefused.refuse("verification-failed", "The relationship's statement is missing.");
    if (site.statement.block !== undefined || Placement.canOpenInPlace(site.statement)) {
      const edit = new Placement(this.draft).addChildren(
        site.statement,
        [Placement.oneLine(line)],
        "last",
      );
      if (edit === undefined)
        EditRefused.refuse("not-allowed", "This relationship's line can't be opened.");
      this.draft.apply([edit]);
      return canvasKey;
    }
    const identifier = new ViewEdits(this.draft).nameRelationship(canvasKey);
    const named = this.draft.sources.relationshipSite(identifier);
    if (named === undefined)
      EditRefused.refuse("verification-failed", "The relationship's statement is missing.");
    this.draft.apply([
      new Placement(this.draft).insertAfter(named.statement, [
        Placement.block(`!relationship ${identifier}`, [Placement.oneLine(line)]),
      ]),
    ]);
    return identifier;
  }
}
