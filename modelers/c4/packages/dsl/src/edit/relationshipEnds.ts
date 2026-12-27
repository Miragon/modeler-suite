/*
 * Moving one end of an explicit relationship one level down, from a software system to one of its
 * containers or from a container to one of its components: Structurizr implies relationships
 * upward only, so one written on the element itself never shows in the views inside it. The end's
 * token is rewritten in place (an implicit `-> x` in the element's block gains the child as its
 * source), so the identifier, the values and the block of the statement stay byte for byte.
 */
import {
  elementLayoutKey,
  relationshipLayoutKey,
  type Box,
  type ElementId,
  type Relationship,
} from "@miragon/c4-schema-model";
import type { C4Edit, Statement } from "../types.js";
import type { Draft } from "./draft.js";
import { KIND_WORDS, ElementEdits } from "./elements.js";
import { Identifiers } from "./identifiers.js";
import { Placement } from "./place.js";
import { EditRefused } from "./refusal.js";
import { ViewEdits } from "./views.js";

type MoveEdit = Extract<C4Edit, { type: "moveRelationshipEnd" }>;

/** Moves an end of a relationship in one draft. */
export class RelationshipEndMove {
  readonly #draft: Draft;

  constructor(draft: Draft) {
    this.#draft = draft;
  }

  #nameOf(id: ElementId): string {
    return this.#draft.element(id)?.name ?? id;
  }

  #unnamedBetween(sourceId: ElementId, destinationId: ElementId): string[] {
    return this.#draft.workspace.relationships
      .filter(
        (relationship) =>
          !relationship.implied &&
          relationship.identifier === undefined &&
          relationship.sourceId === sourceId &&
          relationship.destinationId === destinationId,
      )
      .map((relationship) => relationship.canvasKey);
  }

  /** What the move keeps of the relationship, for the read-back check. */
  static #keptValues(relationship: Relationship): string {
    return JSON.stringify({
      description: relationship.description,
      technology: relationship.technology,
      tags: relationship.tags,
      url: relationship.url ?? null,
      properties: Object.entries(relationship.properties ?? {}).sort(([left], [right]) =>
        left < right ? -1 : left > right ? 1 : 0,
      ),
    });
  }

  /**
   * Structurizr evaluates `!relationships` at its line, by the ends among other things, and the
   * modeler doesn't: a moved relationship may change what one selects, or leave it selecting
   * nothing, which Structurizr refuses.
   */
  #bulkRelationshipsLine(): number | undefined {
    for (const { node } of this.#draft.sources.opaque()) {
      if (node.kind !== "statement" || this.#draft.sources.roleOf(node) !== "bulk") continue;
      if (node.tokens[0]?.value.toLowerCase() === "!relationships")
        return ElementEdits.lineOf(this.#draft.text, node.range.start);
    }
    return undefined;
  }

  #checkMovable(relationship: Relationship, edit: MoveEdit): void {
    const fromId = edit.end === "source" ? relationship.sourceId : relationship.destinationId;
    const child = this.#draft.element(edit.to);
    if (child === undefined)
      EditRefused.refuse("not-allowed", `There is no element ${edit.to} in the model.`);
    if (child.parentId !== fromId) {
      EditRefused.refuse("not-allowed", `${child.name} isn't inside ${this.#nameOf(fromId)}.`);
    }
    const sourceId = edit.end === "source" ? edit.to : relationship.sourceId;
    const destinationId = edit.end === "destination" ? edit.to : relationship.destinationId;
    const duplicate = this.#draft.workspace.relationships.some(
      (other) =>
        other.sourceId === sourceId &&
        other.destinationId === destinationId &&
        other.description === relationship.description,
    );
    if (duplicate) {
      EditRefused.refuse(
        "relationship-exists",
        `${this.#nameOf(sourceId)} → ${this.#nameOf(destinationId)} exists already with this description.`,
      );
    }
    const step = this.#draft.sources
      .dynamicSteps()
      .find((candidate) => candidate.relationship === relationship.canvasKey);
    if (step !== undefined) {
      EditRefused.refuse(
        "not-allowed",
        `The dynamic view “${step.view}” shows this relationship, and its step would no longer match it. Edit the text instead.`,
      );
    }
    const site = this.#draft.sources.relationshipSite(relationship.canvasKey);
    if (site === undefined)
      EditRefused.refuse("verification-failed", "The relationship's statement is missing.");
    const byName = site.reopens.find((reopen) =>
      (reopen.tokens[1]?.value ?? "").startsWith("Relationship://"),
    );
    if (byName !== undefined) {
      EditRefused.refuse(
        "not-allowed",
        `The “!relationship” on line ${ElementEdits.lineOf(this.#draft.text, byName.range.start)} names this relationship by its ends, so it would no longer find it. Edit the text instead.`,
      );
    }
    const bulkLine = this.#bulkRelationshipsLine();
    if (bulkLine !== undefined) {
      EditRefused.refuse(
        "not-allowed",
        `The “!relationships” on line ${bulkLine} selects relationships by their ends, and the modeler can't tell what it selects once this one moves. Edit the text instead.`,
      );
    }
    const token = RelationshipEndMove.#endToken(site.form, site.statement, edit.end);
    if (token?.substitutes === true) {
      EditRefused.refuse(
        "not-allowed",
        `This end is set with the constant “${token.raw}”. Edit the text instead.`,
      );
    }
    const definition = this.#draft.sources.elementSite(edit.to)?.definition;
    if (definition === undefined || definition.range.start > site.statement.range.start) {
      EditRefused.refuse(
        "not-allowed",
        `${child.name} is defined below this relationship, and Structurizr reads top to bottom. Move the relationship below ${child.name} in the text, or choose another ${KIND_WORDS[child.kind]}.`,
      );
    }
  }

  /** A dynamic step that showed a relationship before the move must show the same one after it. */
  #refuseTakenStep(
    steps: readonly { readonly view: string; readonly line: number }[],
    stepsBefore: readonly (string | undefined)[],
  ): void {
    const stepsAfter = this.#stepRelationships();
    const taken = stepsBefore.findIndex(
      (shown, index) => shown !== undefined && shown !== stepsAfter[index],
    );
    const step = steps[taken];
    if (step !== undefined) {
      EditRefused.refuse(
        "not-allowed",
        `The step on line ${step.line} of the dynamic view “${step.view}” would show another relationship once this one moves. Edit the text instead.`,
      );
    }
  }

  /**
   * What each dynamic step shows, in document order: the ends and values of its relationship. A
   * step written by its ends shows the first relationship between them (the one with its
   * description first), so a relationship moved in between them may take a step over.
   */
  #stepRelationships(): (string | undefined)[] {
    const byKey = new Map(
      this.#draft.workspace.relationships.map((relationship) => [
        relationship.canvasKey,
        relationship,
      ]),
    );
    return this.#draft.sources.dynamicSteps().map(({ relationship }) => {
      const shown = relationship === undefined ? undefined : byKey.get(relationship);
      return (
        shown &&
        JSON.stringify([shown.sourceId, shown.destinationId, shown.description, shown.technology])
      );
    });
  }

  /** The token that names the end; undefined for the scope of an implicit relationship's source. */
  static #endToken(
    form: "explicit" | "implicit",
    statement: Statement,
    end: "source" | "destination",
  ) {
    if (form === "explicit") return statement.tokens[end === "source" ? 0 : 2];
    return end === "source" ? undefined : statement.tokens[1];
  }

  /** The text edit that names the child at the end: its token rewritten, or put before `->`. */
  #endEdit(canvasKey: string, end: "source" | "destination", to: ElementId) {
    const site = this.#draft.sources.relationshipSite(canvasKey);
    if (site === undefined)
      EditRefused.refuse("verification-failed", "The relationship's statement is missing.");
    const token = RelationshipEndMove.#endToken(site.form, site.statement, end);
    if (token !== undefined) return Placement.replaceToken(token, to);
    const operator = site.statement.tokens[0];
    if (operator === undefined)
      EditRefused.refuse("verification-failed", "The relationship has no operator.");
    return { start: operator.range.start, end: operator.range.start, insert: `${to} ` };
  }

  /** SPEC 3.4 `moveRelationshipEnd`. */
  moveRelationshipEnd(edit: MoveEdit): void {
    const original = this.#draft.relationship(edit.key);
    if (original === undefined)
      EditRefused.refuse("not-allowed", "There is no such relationship in the model.");
    if (original.implied) {
      EditRefused.refuse(
        "not-allowed",
        "An implied relationship comes from another one. Move that relationship instead.",
      );
    }
    this.#checkMovable(original, edit);
    const steps = this.#draft.sources.dynamicSteps().map(({ view, statement }) => ({
      view,
      line: ElementEdits.lineOf(this.#draft.text, statement.range.start),
    }));
    const view = this.#draft.context.view;
    const entry = this.#draft.view(view);
    if (entry === undefined || !entry.editable) {
      EditRefused.refuse(
        "view-not-editable",
        "This view can't be edited on the canvas. Edit it in the text.",
      );
    }
    const originalKey = original.canvasKey;
    const oldSourceId = original.sourceId;
    const oldDestinationId = original.destinationId;
    const sourceId = edit.end === "source" ? edit.to : oldSourceId;
    const destinationId = edit.end === "destination" ? edit.to : oldDestinationId;
    const kept = RelationshipEndMove.#keptValues(original);

    new ViewEdits(this.#draft).prepareView(view);
    new ViewEdits(this.#draft).pin(view);
    new Identifiers(this.#draft).ensureIdentifiers([edit.to]);
    let key = this.#draft.relationshipKeyNow(originalKey);
    const ambiguous =
      this.#unnamedBetween(oldSourceId, oldDestinationId).length > 1 ||
      this.#unnamedBetween(sourceId, destinationId).length > 0;
    if (original.identifier === undefined && ambiguous) {
      key = new ViewEdits(this.#draft).nameRelationship(key, { sourceId, destinationId });
    }
    const identifier = this.#draft.relationship(key)?.identifier;
    const layoutKeyBefore = this.#draft.relationship(key)?.key;
    const shownBefore = new Set(this.#draft.members(view)?.elements ?? []);
    const stepsBefore = this.#stepRelationships();

    this.#draft.apply([this.#endEdit(key, edit.end, edit.to)]);

    this.#refuseTakenStep(steps, stepsBefore);

    const moved = this.#draft.relationship(identifier ?? `${sourceId}->${destinationId}`);
    if (
      moved === undefined ||
      moved.implied ||
      moved.sourceId !== sourceId ||
      moved.destinationId !== destinationId
    ) {
      EditRefused.refuse("verification-failed", "The relationship could not be moved.");
    }
    if (moved.canvasKey !== key)
      this.#draft.rename({ kind: "relationship", from: key, to: moved.canvasKey });
    this.#draft.intent.changeRelationship(
      originalKey,
      edit.end === "source" ? { sourceId: edit.to } : { destinationId: edit.to },
    );
    if (moved.key !== undefined) this.#draft.intent.allowImpliedFrom(moved.key);

    if (layoutKeyBefore !== undefined) {
      this.#followLayoutKeys(layoutKeyBefore, `implied:${oldSourceId}->${oldDestinationId}`);
    }
    const boxes = this.#writeArrivals(view, shownBefore, edit.boxes);

    const finalKey = moved.canvasKey;
    this.#draft.intent.check((after) => {
      const relationship = after.workspace.relationships.find(
        (candidate) => candidate.canvasKey === finalKey,
      );
      if (
        relationship === undefined ||
        relationship.implied ||
        relationship.sourceId !== sourceId ||
        relationship.destinationId !== destinationId
      ) {
        return `the moved relationship ${finalKey} doesn't resolve`;
      }
      if (
        relationship.identifier !== identifier ||
        RelationshipEndMove.#keptValues(relationship) !== kept
      ) {
        return `the moved relationship ${finalKey} changed besides its end`;
      }
      const definition = after.workspace.views.find((candidate) => candidate.key === view);
      for (const [name, value] of boxes) {
        if (definition?.properties[name] !== value)
          return `the layout key ${name} doesn't read back`;
      }
      return undefined;
    });
  }

  /**
   * The relationship's bends in every view that drew it. No static view draws an element and its
   * child together, so none draws the moved relationship there: the bends go to the implied
   * relationship that takes its place between the old ends, else they go, so no key is left that
   * names nothing.
   */
  #followLayoutKeys(layoutKeyBefore: string, impliedKey: string): void {
    const from = relationshipLayoutKey(layoutKeyBefore);
    const to = relationshipLayoutKey(impliedKey);
    for (const definition of this.#draft.workspace.views) {
      if (definition.properties[from] === undefined) continue;
      const shown = this.#draft.members(definition.key)?.relationships ?? [];
      const implied =
        shown.includes(impliedKey) &&
        this.#draft.relationship(impliedKey)?.key === impliedKey &&
        definition.properties[to] === undefined;
      if (implied)
        new ViewEdits(this.#draft).renameViewProperties(definition.key, new Map([[from, to]]));
      else new ViewEdits(this.#draft).setViewProperties(definition.key, new Map([[from, null]]));
    }
  }

  /**
   * The elements the move brings into the pinned current view get the boxes the canvas drew them
   * at, so they don't move once the next edit pins them.
   */
  #writeArrivals(
    view: string,
    shownBefore: ReadonlySet<ElementId>,
    boxes: ReadonlyMap<ElementId, Box> | undefined,
  ): Map<string, string> {
    if (boxes === undefined || boxes.size === 0 || !new ViewEdits(this.#draft).isPinned(view))
      return new Map();
    const stored = this.#draft.workspace.views.find(
      (candidate) => candidate.key === view,
    )?.properties;
    const arrived = (this.#draft.members(view)?.elements ?? []).filter(
      (id) => !shownBefore.has(id) && boxes.has(id) && stored?.[elementLayoutKey(id)] === undefined,
    );
    if (arrived.length === 0) return new Map();
    new Identifiers(this.#draft).ensureIdentifiers(arrived);
    const changes = new Map(
      arrived.map((id) => [
        elementLayoutKey(id),
        new ViewEdits(this.#draft).encodeBox(id, boxes.get(id) as Box),
      ]),
    );
    new ViewEdits(this.#draft).setViewProperties(view, changes);
    return changes;
  }
}
