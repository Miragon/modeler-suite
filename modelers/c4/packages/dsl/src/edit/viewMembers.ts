import { C4Workspace, type ElementId, type ViewKey } from "@miragon/c4-schema-model";
import { parseWorkspace } from "../parse.js";
import type { ViewSite } from "../semantic/index.js";
import type { ParseResult, Statement, TextEdit } from "../types.js";
import type { Draft } from "./draft.js";
import { Identifiers } from "./identifiers.js";
import { Placement, type Written } from "./place.js";
import { ViewEdits } from "./views.js";
import { EditRefused } from "./refusal.js";
import { TextEdits } from "./textEdits.js";
import { DslValue } from "./write.js";

const KEYWORD_TERMS: ReadonlySet<string> = new Set(["include", "exclude", "animationstep"]);

export class ViewMembershipEdits {
  constructor(private readonly draft: Draft) {}

  /** Rule 6 for an element the view should show: a matching `exclude` token goes, else `include <id>`. */
  includeElement(key: ViewKey, id: ElementId): void {
    if (ViewMembershipEdits.#isMember(this.draft.parse, key, id)) return;
    const excludes = ViewMembershipEdits.#termsNaming(this.draft, key, id, "exclude");
    if (excludes.length > 0) {
      const edits = ViewMembershipEdits.#termRemovals(this.draft, excludes);
      const result = ViewMembershipEdits.#trial(this.draft, edits);
      if (ViewMembershipEdits.#isMember(result, key, id)) {
        this.draft.touch(key);
        this.draft.apply(edits);
        return;
      }
    }
    new Identifiers(this.draft).ensureIdentifiers([id]);
    ViewMembershipEdits.#appendContent(this.draft, key, [Placement.oneLine(`include ${id}`)]);
  }

  /** Rule 6 for an element the view should no longer show: its include token, else `exclude <id>`. */
  excludeElement(key: ViewKey, id: ElementId): void {
    ViewMembershipEdits.#excludeMember(this.draft, key, id);
    if (!ViewMembershipEdits.#isMember(this.draft.parse, key, id))
      ViewMembershipEdits.#dropAnimationTerms(this.draft, key, id);
  }

  /** Rule 6 for a relationship: excluded by identifier, by `"<src>-><dst>"`, or named first. */
  excludeRelationship(key: ViewKey, canvasKey: string): void {
    if (!ViewMembershipEdits.#isMember(this.draft.parse, key, canvasKey, true)) return;
    const relationship = this.draft.relationship(canvasKey);
    if (relationship === undefined) return;
    const members = this.draft.members(key);
    new Identifiers(this.draft).ensureIdentifiers([
      relationship.sourceId,
      relationship.destinationId,
    ]);
    const pairExpression = new DslValue(
      `${relationship.sourceId}->${relationship.destinationId}`,
    ).quoted();
    if (relationship.implied) {
      ViewMembershipEdits.#appendContent(this.draft, key, [
        Placement.oneLine(`exclude ${pairExpression}`),
      ]);
      return;
    }
    if (relationship.identifier !== undefined) {
      ViewMembershipEdits.#appendContent(this.draft, key, [
        Placement.oneLine(`exclude ${relationship.identifier}`),
      ]);
      return;
    }
    const shown = (members?.relationships ?? []).map((shownKey) =>
      this.draft.relationship(shownKey),
    );
    const samePair = shown.filter(
      (other) =>
        other !== undefined &&
        other.canvasKey !== canvasKey &&
        other.sourceId === relationship.sourceId &&
        other.destinationId === relationship.destinationId,
    );
    const relatives = shown.filter(
      (other) =>
        other?.implied === true &&
        relationship.key !== undefined &&
        other.impliedBy === relationship.key,
    );
    if (relationship.key !== undefined && samePair.length === 0 && relatives.length === 0) {
      ViewMembershipEdits.#appendContent(this.draft, key, [
        Placement.oneLine(`exclude ${pairExpression}`),
      ]);
      return;
    }
    const identifier = new ViewEdits(this.draft).nameRelationship(canvasKey);
    ViewMembershipEdits.#appendContent(this.draft, key, [
      Placement.oneLine(`exclude ${identifier}`),
    ]);
  }

  /** A child statement after the view's last include or exclude, else as its first child (rule 6). */
  static #appendContent(draft: Draft, key: ViewKey, lines: readonly Written[]): void {
    draft.touch(key);
    const site = draft.sources.viewSite(key) as ViewSite;
    const anchor = ViewEdits.contentStatements(site).at(-1);
    const edit = new Placement(draft).addChildren(site.statement, lines, anchor ?? "first");
    if (edit === undefined) EditRefused.refuse("not-allowed", "This view's line can't be opened.");
    draft.apply([edit]);
  }

  /** Exact identifier terms of the view's include or exclude statements that name `id`. */
  static #termsNaming(draft: Draft, key: ViewKey, id: ElementId, kind: "include" | "exclude") {
    const site = draft.sources.viewSite(key) as ViewSite;
    const statements = new Set(
      site.contents.filter((content) => content.kind === kind).map((content) => content.statement),
    );
    return draft.sources
      .references(id)
      .filter((reference) => reference.kind === "view-term" && reference.exact)
      .filter((reference) => statements.has(reference.statement));
  }

  /** The index of a view statement's first term: after its keyword, or 0 for an animation line. */
  static termStart(statement: Statement): number {
    return KEYWORD_TERMS.has(statement.tokens[0]?.value.toLowerCase() ?? "") ? 1 : 0;
  }

  /** The edits that remove tokens of statements, a statement whose every term goes as a whole. */
  static #termRemovals(
    draft: Draft,
    terms: readonly { readonly statement: Statement; readonly token: number }[],
  ): TextEdit[] {
    const byStatement = new Map<Statement, Set<number>>();
    for (const term of terms) {
      byStatement.set(
        term.statement,
        new Set([...(byStatement.get(term.statement) ?? []), term.token]),
      );
    }
    const whole: Statement[] = [];
    const edits: TextEdit[] = [];
    for (const [statement, tokens] of byStatement) {
      if (tokens.size >= statement.tokens.length - ViewMembershipEdits.termStart(statement))
        whole.push(statement);
      else edits.push(...Placement.removeTokens(draft.text, statement, tokens));
    }
    return [...edits, ...Placement.removals(draft.text, whole)];
  }

  static #trial(draft: Draft, edits: readonly TextEdit[]): ParseResult {
    return parseWorkspace(new TextEdits(draft.text).apply(edits));
  }

  static #isMember(parse: ParseResult, key: ViewKey, id: ElementId, relationship = false): boolean {
    const entry = C4Workspace.of(parse.workspace).catalog().resolve(key);
    if (entry === undefined) return false;
    const members = C4Workspace.of(parse.workspace).members(entry);
    return relationship ? members.relationships.includes(id) : members.elements.includes(id);
  }

  /**
   * Animation steps that name an element the view no longer shows: Structurizr refuses a step
   * that adds nothing, so its term goes, and a step or `animation` block left empty goes too.
   */
  static #dropAnimationTerms(draft: Draft, key: ViewKey, id: ElementId): void {
    const site = draft.sources.viewSite(key);
    if (site === undefined) return;
    const inView = (statement: Statement) => new ViewEdits(draft).viewKeyOf(statement) === key;
    const terms = draft.sources
      .references(id)
      .filter(
        (reference) =>
          reference.kind === "animation-term" && reference.exact && inView(reference.statement),
      );
    if (terms.length === 0) return;
    draft.intent.dropAnimationTerm(key, id);
    const removedSteps = new Set(
      terms
        .map((term) => term.statement)
        .filter(
          (statement) =>
            terms.filter((term) => term.statement === statement).length >=
            statement.tokens.length - ViewMembershipEdits.termStart(statement),
        ),
    );
    const emptiedBlocks = site.animations.filter((animation) => {
      const lines = Placement.statementChildren(animation);
      return (
        animation.block !== undefined &&
        lines.length > 0 &&
        lines.every((line) => removedSteps.has(line))
      );
    });
    const edits =
      emptiedBlocks.length > 0
        ? [
            ...ViewMembershipEdits.#termRemovals(
              draft,
              terms.filter(
                (term) => !emptiedBlocks.some((block) => Placement.contains(block, term.statement)),
              ),
            ),
            ...Placement.removals(draft.text, emptiedBlocks),
          ]
        : ViewMembershipEdits.#termRemovals(draft, terms);
    draft.touch(key);
    draft.apply(edits);
  }

  static #excludeMember(draft: Draft, key: ViewKey, id: ElementId): void {
    if (!ViewMembershipEdits.#isMember(draft.parse, key, id)) return;
    const entry = draft.view(key);
    if (entry?.type === "systemContext" && entry.scopeId === id) {
      EditRefused.refuse(
        "not-allowed",
        "A system context view always shows its system. To leave it out, delete the view.",
      );
    }
    const includes = ViewMembershipEdits.#termsNaming(draft, key, id, "include");
    if (includes.length > 0) {
      const edits = ViewMembershipEdits.#termRemovals(draft, includes);
      const result = ViewMembershipEdits.#trial(draft, edits);
      if (!ViewMembershipEdits.#isMember(result, key, id)) {
        draft.touch(key);
        draft.apply(edits);
        return;
      }
    }
    new Identifiers(draft).ensureIdentifiers([id]);
    ViewMembershipEdits.#appendContent(draft, key, [Placement.oneLine(`exclude ${id}`)]);
  }
}
