/*
 * `C4Document.applyEdit` (SPEC 3.4): prepares, plans, re-parses, verifies and returns one edit as
 * text edits against the input, with their inverse. Pure and total: every failure is a refused
 * outcome. The id-stabilising pre-pass runs the operation again with the implicit identifiers
 * written of every anonymous element whose derived id the operation would otherwise shift.
 */
import {
  C4Workspace,
  type ElementDigest,
  type ElementId,
  type FieldName,
  type ViewKey,
} from "@miragon/c4-schema-model";
import { parseWorkspace } from "../parse.js";
import { SourceIndexing } from "../semantic/index.js";
import type {
  C4Edit,
  DeleteImpact,
  EditContext,
  EditOutcome,
  ParseResult,
  SmartDeletePlan,
  TextEdit,
} from "../types.js";
import { Draft } from "./draft.js";
import { ElementFieldEdits } from "./elementFields.js";
import { ElementEdits } from "./elements.js";
import { ExampleEdit } from "./example.js";
import { Identifiers } from "./identifiers.js";
import { EditRefused, GENERIC_MESSAGE } from "./refusal.js";
import { RelationshipEndMove } from "./relationshipEnds.js";
import { RelationshipEdits } from "./relationships.js";
import { SmartDelete } from "./smartDelete.js";
import { StyleEdits } from "./styles.js";
import { TextEdits } from "./textEdits.js";
import { ViewOperations } from "./viewOperations.js";
import { Verification } from "./verify.js";
import { ViewMembershipEdits } from "./viewMembers.js";

const MAXIMUM_ROUNDS = 16;

/**
 * A workspace's text as the parser read it, and what the canvas asks of it: an edit, a delete
 * and what goes with it. The parse stays read-only data (`parse`); an edit returns a new one in
 * its outcome.
 */
export class C4Document {
  private constructor(readonly parse: ParseResult) {}

  static of(parse: ParseResult): C4Document {
    return new C4Document(parse);
  }

  /** Plans, applies, re-parses and verifies one edit (SPEC 3.4); pure, never throws. */
  applyEdit(edit: C4Edit, context: EditContext): EditOutcome {
    try {
      const original = C4Document.#ownParse(this.parse);
      if (!original.ok) {
        return {
          ok: false,
          reason: "not-allowed",
          message: "The text has a problem that stops the canvas. Fix it in the text first.",
        };
      }
      return C4Document.#run(original, C4Document.#withPlainLineBreaks(edit), context);
    } catch (error) {
      if (error instanceof EditRefused) {
        const detail = (error as EditRefused & { detail?: string }).detail;
        return {
          ok: false,
          reason: error.reason,
          message: error.message,
          ...(detail === undefined ? {} : { detail }),
        } as EditOutcome;
      }
      return {
        ok: false,
        reason: "verification-failed",
        message: GENERIC_MESSAGE,
        detail: String(error),
      } as EditOutcome;
    }
  }

  /** Which selected items Delete removes from the model, which only from the view (SPEC 5.4). */
  planSmartDelete(
    view: ViewKey,
    ids: readonly ElementId[],
    relationships: readonly string[],
  ): SmartDeletePlan {
    return new SmartDelete(this.parse).plan(view, ids, relationships);
  }

  /** What "Delete from model…" names in its confirmation (SPEC 5.4). */
  deleteImpact(ids: readonly ElementId[], relationships: readonly string[]): DeleteImpact {
    return new SmartDelete(this.parse).impact(ids, relationships);
  }

  /** The 1-based line of the element's defining statement, when the parse knows it. */
  definitionLine(id: ElementId): number | undefined {
    const { text } = this.parse;
    try {
      const start = this.parse.sources.element(id)?.definition.range.start;
      if (start === undefined) return undefined;
      let line = 1;
      for (let index = 0; index < start && index < text.length; index += 1) {
        if (text.charCodeAt(index) === 10) line += 1;
      }
      return line;
    } catch {
      return undefined;
    }
  }

  /**
   * The constant a field of the element is written with, `${PAYMENTS_NAME}`, without the quotes
   * of the token around it (the edit layer names it the same way), when the parse's source index
   * knows it.
   */
  substitutedConstant(id: ElementId, field: FieldName): string | undefined {
    try {
      const source = this.parse.sources.field(id, field);
      if (!source || source.token === undefined) return undefined;
      const raw = source.statement.tokens[source.token]?.raw;
      return raw === undefined ? undefined : (/\$\{[^}]+\}/.exec(raw)?.[0] ?? raw);
    } catch {
      return undefined;
    }
  }

  /** A parse of this package for `document`: a parse from elsewhere (a test's fake) is read again. */
  static #ownParse(document: ParseResult): ParseResult {
    return SourceIndexing.semanticSources(document.sources) === undefined
      ? parseWorkspace(document.text)
      : document;
  }

  /**
   * The DSL stores a line break in a value only as `\n`, so a carriage return a pasted value
   * brings along would read back differently and fail verification.
   */
  static #withPlainLineBreaks(edit: C4Edit): C4Edit {
    const plain = (value: string) => value.replace(/\r\n?/g, "\n");
    const fields = <T extends object>(record: T): T =>
      Object.fromEntries(
        Object.entries(record).map(([name, value]) => [
          name,
          typeof value === "string" ? plain(value) : value,
        ]),
      ) as T;
    switch (edit.type) {
      case "createElement":
        return edit.name === undefined ? edit : { ...edit, name: plain(edit.name) };
      case "createRelationship":
        return fields(edit);
      case "updateElement":
      case "updateRelationship":
      case "updateView":
      case "updateWorkspace":
        return { ...edit, fields: fields(edit.fields) } as C4Edit;
      default:
        return edit;
    }
  }

  static #run(original: ParseResult, edit: C4Edit, context: EditContext): EditOutcome {
    const stable = new Set<ElementId>();
    for (let round = 0; ; round += 1) {
      const draft = new Draft(original, context);
      if (stable.size > 0) new Identifiers(draft).ensureIdentifiers(stable);
      C4Document.#perform(draft, edit);
      const shifted = C4Document.#shiftedIds(original, draft);
      const fresh = shifted.filter((id) => !stable.has(id));
      if (fresh.length === 0 || round >= MAXIMUM_ROUNDS) return C4Document.#finish(original, draft);
      for (const id of fresh) stable.add(id);
    }
  }

  static #perform(draft: Draft, edit: C4Edit): void {
    switch (edit.type) {
      case "createElement":
        new ElementEdits(draft).createElement(edit);
        if (edit.connectFrom !== undefined) C4Document.#connectCreated(draft, edit.connectFrom);
        return;
      case "createRelationship":
        new RelationshipEdits(draft).createRelationship(edit);
        return;
      case "updateElement":
        C4Document.#updateElementWithIntent(draft, edit);
        return;
      case "updateRelationship":
        C4Document.#updateRelationshipWithIntent(draft, edit);
        return;
      case "moveRelationshipEnd":
        new RelationshipEndMove(draft).moveRelationshipEnd(edit);
        return;
      case "renameIdentifier":
        new ElementEdits(draft).renameIdentifier(edit.id, edit.identifier);
        draft.intent.allowOpaqueChanges();
        return;
      case "setLayout":
        new ViewOperations(draft).setLayout(edit);
        return;
      case "smartDelete":
        new ViewOperations(draft).smartDelete(edit);
        return;
      case "deleteFromModel":
        new ViewOperations(draft).deleteFromModelInView(edit.ids, edit.relationships);
        return;
      case "removeFromView":
        new ViewOperations(draft).removeFromView(draft.context.view, edit.ids, edit.relationships);
        return;
      case "includeInView":
        new ViewOperations(draft).includeInView(edit);
        return;
      case "createView":
        new ViewOperations(draft).createView(edit);
        return;
      case "updateView":
        new ViewOperations(draft).updateView(edit);
        return;
      case "deleteView":
        new ViewOperations(draft).deleteView(edit);
        return;
      case "clearLayout":
        new ViewOperations(draft).layOutAutomatically();
        return;
      case "updateWorkspace":
        new ViewOperations(draft).updateWorkspace(edit);
        return;
      case "applyC4Colours":
        draft.intent.allowStyleChanges();
        new StyleEdits(draft).applyC4Colours();
        return;
      case "insertExample":
        new ExampleEdit(draft).insertExample(edit.exampleText);
        return;
    }
  }

  /**
   * The relationship of an append: from `sourceId` to the element the same edit just created, which
   * the view then includes unless the relationship already took it in.
   */
  static #connectCreated(draft: Draft, sourceId: ElementId): void {
    const created = draft.created.elements.at(-1);
    if (created === undefined) return;
    new RelationshipEdits(draft).createRelationship({
      type: "createRelationship",
      sourceId,
      destinationId: created,
    });
    new ViewMembershipEdits(draft).includeElement(draft.context.view, created);
  }

  static #updateElementWithIntent(
    draft: Draft,
    edit: Extract<C4Edit, { type: "updateElement" }>,
  ): void {
    const before = draft.element(edit.id);
    new ElementFieldEdits(draft).updateElement(edit);
    if (before === undefined) return;
    const renamed =
      draft.idChanges.find((change) => change.kind === "element" && change.from === edit.id)?.to ??
      edit.id;
    const after = draft.element(renamed);
    if (after === undefined) return;
    const expected: Partial<ElementDigest> = {
      ...(edit.fields.name === undefined ? {} : { name: edit.fields.name }),
      ...(edit.fields.description === undefined ? {} : { description: edit.fields.description }),
      ...(edit.fields.technology === undefined ? {} : { technology: edit.fields.technology }),
      ...(edit.fields.metadata === undefined ? {} : { metadata: edit.fields.metadata }),
      ...(edit.fields.tags === undefined ? {} : { ownTags: after.ownTags }),
      ...(edit.fields.url === undefined
        ? {}
        : {
            url: edit.fields.url === null || edit.fields.url === "" ? undefined : edit.fields.url,
          }),
    };
    draft.intent.changeElement(edit.id, expected);
    if (edit.fields.tags !== undefined) {
      const wanted = [
        ...new Set(edit.fields.tags.map((tag) => tag.trim()).filter((tag) => tag !== "")),
      ];
      draft.intent.check(() =>
        wanted.join(",") === after.ownTags.join(",") ? undefined : "the tags don't read back",
      );
    }
    if (draft.idChanges.some((change) => change.kind === "element"))
      draft.intent.allowOpaqueChanges();
  }

  static #updateRelationshipWithIntent(
    draft: Draft,
    edit: Extract<C4Edit, { type: "updateRelationship" }>,
  ): void {
    const before = draft.relationship(edit.key);
    new RelationshipEdits(draft).updateRelationship(edit);
    if (before === undefined) return;
    const after = draft.relationship(draft.relationshipKeyNow(edit.key));
    draft.intent.changeRelationship(before.canvasKey, {
      ...(edit.fields.description === undefined ? {} : { description: edit.fields.description }),
      ...(edit.fields.technology === undefined ? {} : { technology: edit.fields.technology }),
      ...(edit.fields.tags === undefined || after === undefined ? {} : { tags: after.tags }),
      ...(edit.fields.url === undefined
        ? {}
        : {
            url: edit.fields.url === null || edit.fields.url === "" ? undefined : edit.fields.url,
          }),
    });
  }

  /**
   * Elements whose id the operation shifted although it didn't target them: for each, the nearest
   * anonymous element at or above it, whose implicit identifier the next round writes first.
   */
  static #shiftedIds(original: ParseResult, draft: Draft): ElementId[] {
    const renamed = new Map<ElementId, ElementId>();
    for (const change of draft.idChanges)
      if (change.kind === "element") renamed.set(change.from, change.to);
    const byId = new Map(original.workspace.elements.map((element) => [element.id, element]));
    const after = new Map(draft.workspace.elements.map((element) => [element.id, element]));
    const removed = draft.intent.removedElements;
    const shifted = new Set<ElementId>();
    for (const element of original.workspace.elements) {
      if (removed.has(element.id)) continue;
      const id = renamed.get(element.id) ?? element.id;
      const counterpart = after.get(id);
      const parent =
        element.parentId === undefined
          ? undefined
          : (renamed.get(element.parentId) ?? element.parentId);
      const named = draft.intent.elementFields.get(element.id)?.name ?? element.name;
      if (
        counterpart !== undefined &&
        counterpart.kind === element.kind &&
        counterpart.parentId === parent &&
        counterpart.name === named
      ) {
        continue;
      }
      for (
        let current: typeof element | undefined = element;
        current !== undefined;
        current = current.parentId === undefined ? undefined : byId.get(current.parentId)
      ) {
        if (current.implicit) {
          shifted.add(current.id);
          break;
        }
      }
    }
    return [...shifted];
  }

  static #outcomeView(original: ParseResult, draft: Draft): ViewKey {
    if (draft.chosenView !== undefined) return draft.chosenView;
    const before = C4Workspace.of(original.workspace).catalog();
    const after = C4Workspace.of(draft.workspace).catalog();
    const current = draft.context.view;
    const entry = before.resolve(current);
    if (
      entry !== undefined &&
      entry.state !== "written" &&
      entry.scopeId !== undefined &&
      entry.type !== "systemLandscape"
    ) {
      const scope = draft.idChanges.find(
        (change) => change.kind === "element" && change.from === entry.scopeId,
      )?.to;
      if (scope !== undefined)
        return after.draftFor(entry.type as "systemContext" | "container" | "component", scope).key;
    }
    if (after.resolve(current) !== undefined) return current;
    for (
      let parent = before.parentOf(current);
      parent !== undefined;
      parent = before.parentOf(parent.key)
    ) {
      if (after.resolve(parent.key) !== undefined) return parent.key;
    }
    return after.defaultView().key;
  }

  static #finish(original: ParseResult, draft: Draft): EditOutcome {
    const after = draft.parse;
    const { edits, inverse } = new TextEdits(original.text).diff(after.text);
    if (edits.length > 0) {
      const verified = new Verification(original, after).verify(
        { intent: draft.intent, changes: draft.idChanges, created: draft.created },
        edits,
      );
      if (verified.appeared) draft.notice("implied-relationship-appears");
    }
    return {
      ok: true,
      text: after.text,
      edits,
      inverse,
      document: after,
      view: C4Document.#outcomeView(original, draft),
      fresh: draft.fresh,
      idChanges: draft.idChanges,
      created: draft.created,
      notices: [...draft.notices],
    };
  }
}

/** Non-overlapping edits against `text`, applied back to front. */
export function applyTextEdits(text: string, edits: readonly TextEdit[]): string {
  return new TextEdits(text).apply(edits);
}
