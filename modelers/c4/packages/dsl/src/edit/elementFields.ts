import {
  deriveIdentifier,
  type ElementId,
  type ElementKind,
  type FieldName,
  type ModelElement,
} from "@miragon/c4-schema-model";
import { parseWorkspace } from "../parse.js";
import type { C4Edit, ElementFields, Statement, TextEdit } from "../types.js";
import type { Draft } from "./draft.js";
import { ELEMENT_SLOTS, ElementEdits, KIND_WORDS } from "./elements.js";
import { Identifiers } from "./identifiers.js";
import { Placement } from "./place.js";
import { EditRefused } from "./refusal.js";
import { TextEdits } from "./textEdits.js";
import { ViewEdits } from "./views.js";
import { DslValue } from "./write.js";

const NOT_EDITABLE: Readonly<Record<string, string>> = {
  substitution: "Set with a constant. Edit the constant in the text.",
  bulk: "Set by an !elements statement. Edit the text instead.",
  "several-statements": "Tags are set in several places. Edit the text instead.",
  include: "Set in an included file. Edit that file instead.",
};

export class ElementFieldEdits {
  constructor(private readonly draft: Draft) {}

  /**
   * SPEC 3.4 `updateElement`: each field into its effective source (3.5); a fresh name renames the
   * identifier (3.3), also the default name confirmed as it is.
   */
  updateElement(edit: Extract<C4Edit, { type: "updateElement" }>): void {
    const element = this.draft.requireElement(edit.id);
    const changes = ElementFieldEdits.#changedFields(element, edit.fields);
    const confirmsFreshName = edit.fields.name === element.name && this.draft.fresh.has(element.id);
    if (changes.size === 0 && !confirmsFreshName) return;
    for (const [field, value] of changes) {
      if (!ElementFieldEdits.#fieldApplies(element.kind, field)) {
        EditRefused.refuse("field-not-editable", `A ${KIND_WORDS[element.kind]} has no ${field}.`);
      }
      if (!element.fields[field].editable)
        EditRefused.refuse("field-not-editable", this.#notEditableMessage(element, field));
      if (typeof value === "string") {
        if (field === "url") ElementEdits.checkUrl(value);
        else ElementEdits.checkValue(value);
      }
    }
    const name = changes.get("name") ?? (confirmsFreshName ? element.name : undefined);
    if (typeof name === "string") {
      if (name.trim() === "")
        EditRefused.refuse("unrepresentable-value", "An element needs a name.");
      new ElementEdits(this.draft).checkNameFree(element.kind, element.parentId, name, element.id);
    }
    const view = this.draft.context.view;
    if (
      changes.has("tags") &&
      this.draft.view(view)?.editable === true &&
      this.draft.members(view)?.elements.includes(element.id)
    ) {
      new ViewEdits(this.draft).prepareView(view);
      new ViewEdits(this.draft).pin(view);
    }
    if (typeof name === "string") new Identifiers(this.draft).ensureIdentifiers([element.id]);
    for (const [field, value] of changes) this.#writeElementField(element.id, field, value);
    if (typeof name === "string" && this.draft.fresh.has(element.id))
      this.#nameFresh(element.id, name);
  }

  /** The first name of a fresh element renames its random identifier after it. */
  #nameFresh(id: ElementId, name: string): void {
    const current = this.draft.requireElement(id);
    const site = this.draft.sources.elementSite(id);
    const mode = site?.mode ?? "flat";
    let local = deriveIdentifier(
      name,
      current.kind,
      new Identifiers(this.draft).identifierRegister(),
      mode,
      current.parentId,
    );
    if (this.draft.context.identifiers === "collision-free")
      local = `${local}_${this.draft.context.random()}`;
    this.draft.named(id);
    if (Identifiers.elementIdOf(local, mode, current.parentId) !== id)
      new ElementEdits(this.draft).renameIdentifier(id, local);
  }

  static #fieldApplies(kind: ElementKind, field: FieldName): boolean {
    if (field === "technology") return kind === "container" || kind === "component";
    if (field === "metadata") return kind === "custom";
    return true;
  }

  #notEditableMessage(element: ModelElement, field: FieldName): string {
    const source = element.fields[field];
    if (source.reason === "substitution") {
      const statement = this.draft.sources.statementAt(source.statement);
      const raw = source.token === undefined ? undefined : statement?.tokens[source.token]?.raw;
      const constant = raw === undefined ? undefined : /\$\{([^}]+)\}/.exec(raw)?.[0];
      if (constant !== undefined) return `Set with “${constant}”. Edit the constant in the text.`;
    }
    return (
      NOT_EDITABLE[source.reason ?? ""] ??
      "This field can't be edited on the canvas. Edit the text instead."
    );
  }

  /** The values of `fields` that differ from the element's, normalised. */
  static #changedFields(
    element: ModelElement,
    fields: Partial<ElementFields>,
  ): Map<FieldName, string | readonly string[] | null> {
    const changes = new Map<FieldName, string | readonly string[] | null>();
    if (fields.name !== undefined && fields.name !== element.name) changes.set("name", fields.name);
    if (fields.description !== undefined && fields.description !== element.description) {
      changes.set("description", fields.description);
    }
    if (fields.technology !== undefined && fields.technology !== element.technology) {
      changes.set("technology", fields.technology);
    }
    if (fields.metadata !== undefined && fields.metadata !== element.metadata)
      changes.set("metadata", fields.metadata);
    if (fields.tags !== undefined) {
      const tags = ElementEdits.checkTags(fields.tags);
      if (tags.join("\u0000") !== element.ownTags.join("\u0000")) changes.set("tags", tags);
    }
    if (fields.url !== undefined) {
      const url = fields.url === null || fields.url === "" ? null : fields.url;
      if ((url ?? undefined) !== element.url) changes.set("url", url);
    }
    return changes;
  }

  /** Writes one field where it is effective (SPEC 3.5 "Effective source of a field"). */
  #writeElementField(
    id: ElementId,
    field: FieldName,
    value: string | readonly string[] | null,
  ): void {
    const text = Array.isArray(value) ? value.join(",") : (value as string | null);
    if (text === null || text === "") {
      this.#clearElementField(id, field);
      return;
    }
    const element = this.draft.requireElement(id);
    const source = element.fields[field];
    const site = this.draft.sources.elementSite(id);
    if (site === undefined)
      EditRefused.refuse("verification-failed", "The element's statement is missing.");
    const statement = this.draft.sources.statementAt(source.statement);
    if (source.form === "positional" && statement !== undefined && source.token !== undefined) {
      new ViewEdits(this.draft).writeValueToken(statement, source.token, text);
      return;
    }
    if ((source.form === "statement" || source.form === "reopen") && statement !== undefined) {
      if (field === "tags") {
        const first = statement.tokens[1];
        const last = statement.tokens.at(-1);
        if (first === undefined || last === undefined)
          EditRefused.refuse("verification-failed", "The tags statement is empty.");
        this.draft.apply([
          { start: first.range.start, end: last.range.end, insert: new DslValue(text).quoted() },
        ]);
        return;
      }
      new ViewEdits(this.draft).writeValueToken(statement, 1, text);
      return;
    }
    if (field === "url") {
      new ElementEdits(this.draft).addElementChild(
        id,
        Placement.oneLine(`url ${new DslValue(text).quoted()}`),
      );
      return;
    }
    this.#setPositional(element, site.definition, field, text);
  }

  static #fieldValue(element: ModelElement, field: FieldName): string {
    if (field === "tags") return element.ownTags.join(",");
    if (field === "url") return element.url ?? "";
    return element[field];
  }

  /**
   * Clears a field: a child statement loses its line, the last positional goes, a middle one
   * becomes `""`; an earlier writer that shows through then goes too, an archetype default is
   * overridden with `""` (SPEC 3.5).
   */
  #clearElementField(id: ElementId, field: FieldName): void {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const element = this.draft.requireElement(id);
      if (ElementFieldEdits.#fieldValue(element, field) === "") return;
      const source = element.fields[field];
      if (!source.editable)
        EditRefused.refuse("field-not-editable", this.#notEditableMessage(element, field));
      const statement = this.draft.sources.statementAt(source.statement);
      const site = this.draft.sources.elementSite(id);
      if (statement === undefined || site === undefined) break;
      if (source.form === "positional" && source.token !== undefined) {
        this.#clearPositional(element, field, statement, source.token);
      } else if (source.form === "statement" || source.form === "reopen") {
        this.draft.apply(Placement.removals(this.draft.text, [statement]));
      } else if (source.form === "archetype" && field !== "url" && field !== "tags") {
        this.#setPositional(element, site.definition, field, "");
      } else {
        break;
      }
    }
    if (ElementFieldEdits.#fieldValue(this.draft.requireElement(id), field) !== "") {
      EditRefused.refuse(
        "field-not-editable",
        "This value comes from a default that can't be cleared here. Edit the text instead.",
      );
    }
  }

  /** A positional slot set on the definition, `""` placeholders for skipped slots (SPEC 3.5). */
  #setPositional(
    element: ModelElement,
    definition: Statement,
    field: FieldName,
    value: string,
  ): void {
    const slot = ELEMENT_SLOTS[element.kind][field];
    if (slot === undefined)
      EditRefused.refuse("field-not-editable", `A ${KIND_WORDS[element.kind]} has no ${field}.`);
    const tokens = definition.tokens;
    const existing = tokens[slot];
    if (existing !== undefined) {
      new ViewEdits(this.draft).writeValueToken(definition, slot, value);
      return;
    }
    const last = tokens.at(-1);
    if (last === undefined)
      EditRefused.refuse("verification-failed", "The element's statement is empty.");
    if (last.textBlock) {
      const keyword = field === "tags" ? "tags" : field;
      if (field !== "description" && field !== "technology" && field !== "tags") {
        EditRefused.refuse(
          "not-allowed",
          "This field can't be written after a text block. Edit the text instead.",
        );
      }
      new ElementEdits(this.draft).addElementChild(
        element.id,
        Placement.oneLine(`${keyword} ${new DslValue(value).quoted()}`),
      );
      return;
    }
    const slots = ELEMENT_SLOTS[element.kind];
    const placeholders = Array.from({ length: slot - tokens.length }, (_, offset) => {
      const skipped = (Object.keys(slots) as FieldName[]).find(
        (name) => slots[name] === tokens.length + offset,
      );
      return skipped !== undefined && element.fields[skipped].form === "archetype"
        ? new DslValue(ElementFieldEdits.#fieldValue(element, skipped)).quoted()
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

  /**
   * The last positional goes with trailing `""` placeholders, except those that keep an archetype
   * default away (removing them would change that field); a middle one becomes `""` (SPEC 3.5).
   */
  #clearPositional(
    element: ModelElement,
    field: FieldName,
    statement: Statement,
    index: number,
  ): void {
    const tokens = statement.tokens;
    const token = tokens[index];
    if (token === undefined) return;
    if (index !== tokens.length - 1 || element.archetype !== undefined) {
      this.draft.apply([Placement.replaceToken(token, '""')]);
      return;
    }
    let first = index;
    while (first > 2 && tokens[first - 1]?.raw === '""') first -= 1;
    const removal = (from: number) => {
      const edits: TextEdit[] = [];
      for (let position = from; position <= index; position += 1) {
        const removed = tokens[position];
        if (removed) edits.push(Placement.removeToken(this.draft.text, removed));
      }
      return ElementFieldEdits.#mergeAdjacent(edits);
    };
    const others = (["description", "technology", "metadata", "tags"] as const).filter(
      (name) => name !== field,
    );
    for (let candidate = first; candidate < index; candidate += 1) {
      const edits = removal(candidate);
      const after = parseWorkspace(
        new TextEdits(this.draft.text).apply(edits),
      ).workspace.elements.find((other) => other.id === element.id);
      if (
        after !== undefined &&
        others.every(
          (name) =>
            ElementFieldEdits.#fieldValue(after, name) ===
            ElementFieldEdits.#fieldValue(element, name),
        )
      ) {
        this.draft.apply(edits);
        return;
      }
    }
    this.draft.apply(removal(index));
  }

  static #mergeAdjacent(edits: readonly TextEdit[]): TextEdit[] {
    const sorted = [...edits].sort((left, right) => left.start - right.start);
    const merged: TextEdit[] = [];
    for (const edit of sorted) {
      const last = merged.at(-1);
      if (last && edit.start <= last.end)
        merged[merged.length - 1] = {
          start: last.start,
          end: Math.max(last.end, edit.end),
          insert: "",
        };
      else merged.push(edit);
    }
    return merged;
  }
}
