/*
 * Verification of an edit before it is offered (SPEC 3.4 step 4): the result is importable, has
 * no new error, its primary digest equals the expected transformation of the digest before (the
 * frame condition, the lesson of Wardley's `patchDSL`), and so does the content the modeler keeps
 * unread (`uninterpreted.ts`), implied relationships change only around what the edit added or
 * removed, and the operation's own postconditions hold.
 */
import {
  C4Workspace,
  sameDigest,
  type Diagnostic,
  type ElementDigest,
  type ElementId,
  type RelationshipDigest,
  type SemanticDigest,
  type ViewDigest,
  type ViewKey,
  type Workspace,
} from "@miragon/c4-schema-model";
import { SourceIndexing } from "../semantic/index.js";
import type { IdChange, ParseResult, TextEdit } from "../types.js";
import type { Intent } from "./intent.js";
import { EditRefused } from "./refusal.js";
import { UninterpretedFrame } from "./uninterpreted.js";

export interface Verified {
  readonly appeared: boolean;
}

/** What an edit meant to change: what the frame condition compares the result against. */
interface VerifiedEdit {
  readonly intent: Intent;
  readonly changes: readonly IdChange[];
  readonly created: {
    readonly elements: readonly ElementId[];
    readonly relationships: readonly string[];
  };
}

/** The checks of one edit's result against the parse before it. */
export class Verification {
  readonly #before: ParseResult;
  readonly #after: ParseResult;

  constructor(before: ParseResult, after: ParseResult) {
    this.#before = before;
    this.#after = after;
  }

  static #failure(detail: string): never {
    const error = new EditRefused(
      "verification-failed",
      "Couldn't write this change into the DSL. Edit the text instead.",
    );
    (error as EditRefused & { detail?: string }).detail = detail;
    throw error;
  }

  static #renameAnchor(anchor: string, renames: readonly IdChange[]): string {
    let result = anchor;
    for (const change of renames) {
      if (change.kind !== "element") continue;
      const pattern = new RegExp(
        `(^|[^A-Za-z0-9_.-])${change.from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=$|[^A-Za-z0-9_])`,
        "g",
      );
      result = result.replace(pattern, `$1${change.to}`);
    }
    return result;
  }

  /** Whether a compatibility error sits on the head of a statement with this role. */
  static #onStatement(
    parse: ParseResult,
    diagnostic: Diagnostic,
    role: "animationStep" | "noRelationship" | "dynamicStep",
  ): boolean {
    const sources = SourceIndexing.semanticSources(parse.sources);
    const code = role === "dynamicStep" ? "unresolved-reference" : "invalid-statement";
    if (sources === undefined || diagnostic.code !== code) return false;
    return sources.statements.some(
      (statement) =>
        sources.roleOf(statement) === role &&
        statement.head.start <= diagnostic.range.start &&
        diagnostic.range.end <= statement.head.end,
    );
  }

  /** The ranges of the result that the edits wrote, against the text before them. */
  static #writtenRanges(edits: readonly TextEdit[]): { start: number; end: number }[] {
    let shift = 0;
    return [...edits]
      .sort((left, right) => left.start - right.start)
      .map((edit) => {
        const start = edit.start + shift;
        shift += edit.insert.length - (edit.end - edit.start);
        return { start, end: start + edit.insert.length };
      });
  }

  /**
   * No error whose code and statement identity the input lacked (compared per code, never by
   * offset). An edit that rewrites a statement changes the identity of an error on it, so such an
   * error passes while its code doesn't occur more often than before; an error on a statement the
   * edit didn't write is new.
   */
  #checkNoNewError(renames: readonly IdChange[], edits: readonly TextEdit[] | undefined): void {
    const before = this.#before;
    const after = this.#after;
    const written = edits === undefined ? undefined : Verification.#writtenRanges(edits);
    const rewritten = (diagnostic: Diagnostic) =>
      written === undefined ||
      written.some(
        (range) => range.start <= diagnostic.range.end && diagnostic.range.start <= range.end,
      );
    const errors = (diagnostics: readonly Diagnostic[]) =>
      diagnostics.filter((diagnostic) => diagnostic.severity === "error");
    const beforeByCode = new Map<string, string[]>();
    for (const diagnostic of errors(before.diagnostics)) {
      beforeByCode.set(diagnostic.code, [
        ...(beforeByCode.get(diagnostic.code) ?? []),
        Verification.#renameAnchor(diagnostic.anchor, renames),
      ]);
    }
    const afterByCode = new Map<string, Diagnostic[]>();
    for (const diagnostic of errors(after.diagnostics)) {
      afterByCode.set(diagnostic.code, [...(afterByCode.get(diagnostic.code) ?? []), diagnostic]);
    }
    for (const [code, diagnostics] of afterByCode) {
      const known = [...(beforeByCode.get(code) ?? [])];
      const fresh = diagnostics.filter((diagnostic) => {
        const index = known.indexOf(diagnostic.anchor);
        if (index === -1) return true;
        known.splice(index, 1);
        return false;
      });
      if (
        fresh.length === 0 ||
        (diagnostics.length <= (beforeByCode.get(code)?.length ?? 0) && fresh.every(rewritten))
      )
        continue;
      const first = fresh[0] as Diagnostic;
      if (code === "relationship-exists") {
        throw new EditRefused(
          "relationship-exists",
          "An implied relationship already connects these. Give the new one a description.",
        );
      }
      const step = fresh.find((diagnostic) =>
        Verification.#onStatement(after, diagnostic, "animationStep"),
      );
      if (step !== undefined) {
        throw new EditRefused(
          "not-allowed",
          `The animation step on line ${step.line} would no longer add an element, and Structurizr refuses such a step. Edit the text instead.`,
        );
      }
      const exclusion = fresh.find((diagnostic) =>
        Verification.#onStatement(after, diagnostic, "noRelationship"),
      );
      if (exclusion !== undefined) {
        throw new EditRefused(
          "not-allowed",
          `The “-/>” on line ${exclusion.line} would no longer find a relationship to remove, and Structurizr refuses it then. Edit the text instead.`,
        );
      }
      const dynamicStep = fresh.find((diagnostic) =>
        Verification.#onStatement(after, diagnostic, "dynamicStep"),
      );
      if (dynamicStep !== undefined) {
        throw new EditRefused(
          "not-allowed",
          `The dynamic step on line ${dynamicStep.line} would no longer find the relationship it shows, and Structurizr refuses it then. Edit the text instead.`,
        );
      }
      Verification.#failure(`new error ${code}: ${first.message} (${first.anchor})`);
    }
    const unresolved = (parse: ParseResult) =>
      parse.diagnostics.filter((diagnostic) => diagnostic.code === "unresolved-reference").length;
    if (unresolved(after) > unresolved(before))
      Verification.#failure("a reference no longer resolves");
  }

  static #renamer(
    changes: readonly IdChange[],
  ): (id: ElementId | undefined) => ElementId | undefined {
    const map = new Map<ElementId, ElementId>();
    for (const change of changes) if (change.kind === "element") map.set(change.from, change.to);
    return (id) => (id === undefined ? undefined : (map.get(id) ?? id));
  }

  static #canonical(value: unknown): string {
    if (value === undefined) return "null";
    if (value === null || typeof value !== "object") return JSON.stringify(value);
    if (Array.isArray(value)) return `[${value.map(Verification.#canonical).join(",")}]`;
    if (value instanceof Map) {
      return `{${[...(value as Map<unknown, unknown>)]
        .map(([key, entry]) => `${JSON.stringify(String(key))}:${Verification.#canonical(entry)}`)
        .sort()
        .join(",")}}`;
    }
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${Verification.#canonical(record[key])}`)
      .join(",")}}`;
  }

  /** The expected digest: the one before with the intended changes; created items as they came out. */
  #expectedDigest({ intent, changes, created }: VerifiedEdit): SemanticDigest {
    const before = this.#before;
    const after = this.#after;
    const previous = C4Workspace.of(before.workspace).digest();
    const next = C4Workspace.of(after.workspace).digest();
    const rename = Verification.#renamer(changes);
    const elements = new Map<ElementId, ElementDigest>();
    for (const [id, digest] of previous.elements) {
      if (intent.removedElements.has(id)) continue;
      elements.set(rename(id) as ElementId, {
        ...digest,
        parentId: rename(digest.parentId),
        ...intent.elementFields.get(id),
      });
    }
    for (const id of created.elements) {
      const digest = next.elements.get(id);
      if (digest === undefined) Verification.#failure(`the created element ${id} is missing`);
      elements.set(id, digest);
    }
    const identifiersAfter = new Set(
      after.workspace.relationships.flatMap((relationship) => relationship.identifier ?? []),
    );
    const finalKey = (canvasKey: string) => {
      let current = canvasKey;
      for (const change of changes)
        if (change.kind === "relationship" && change.from === current) current = change.to;
      return current;
    };
    const relationships: RelationshipDigest[] = [];
    const explicitBefore = before.workspace.relationships.filter(
      (relationship) => !relationship.implied,
    );
    explicitBefore.forEach((relationship, index) => {
      if (intent.removedRelationships.has(relationship.canvasKey)) return;
      const digest = previous.relationships[index] as RelationshipDigest;
      relationships.push({
        ...digest,
        identifier: identifiersAfter.has(finalKey(relationship.canvasKey))
          ? finalKey(relationship.canvasKey)
          : digest.identifier,
        sourceId: rename(digest.sourceId) as ElementId,
        destinationId: rename(digest.destinationId) as ElementId,
        ...intent.relationshipFields.get(relationship.canvasKey),
      });
    });
    const explicitAfter = after.workspace.relationships.filter(
      (relationship) => !relationship.implied,
    );
    for (const key of created.relationships) {
      const index = explicitAfter.findIndex((relationship) => relationship.canvasKey === key);
      const digest = next.relationships[index];
      if (digest === undefined) Verification.#failure(`the created relationship ${key} is missing`);
      relationships.push(digest);
    }
    const views = new Map<ViewKey, ViewDigest>();
    for (const [key, digest] of previous.views) {
      if (intent.removedViews.has(key)) continue;
      if (intent.touchedViews.has(key)) continue;
      views.set(key, { ...digest, scopeId: rename(digest.scopeId) });
    }
    for (const [key, digest] of next.views) {
      if (intent.touchedViews.has(key) || !previous.views.has(key)) views.set(key, digest);
    }
    for (const key of intent.touchedViews) {
      if (!intent.removedViews.has(key) && previous.views.has(key) && !next.views.has(key)) {
        Verification.#failure(`the view ${key} went missing`);
      }
    }
    return {
      name: intent.workspaceName ?? previous.name,
      description: intent.workspaceDescription ?? previous.description,
      elements,
      relationships,
      views,
      styles: intent.stylesMayChange ? next.styles : previous.styles,
      opaque:
        intent.opaqueMayChange ||
        intent.removedElements.size > 0 ||
        intent.removedRelationships.size > 0
          ? next.opaque
          : previous.opaque,
    };
  }

  static #describeDifference(expected: SemanticDigest, actual: SemanticDigest): string {
    if (expected.name !== actual.name || expected.description !== actual.description)
      return "workspace name or description";
    if (expected.styles !== actual.styles) return "styles";
    for (const [id, digest] of expected.elements) {
      if (Verification.#canonical(digest) !== Verification.#canonical(actual.elements.get(id)))
        return `element ${id}`;
    }
    for (const id of actual.elements.keys())
      if (!expected.elements.has(id)) return `unexpected element ${id}`;
    for (const [key, digest] of expected.views) {
      if (Verification.#canonical(digest) !== Verification.#canonical(actual.views.get(key)))
        return `view ${key}`;
    }
    for (const key of actual.views.keys())
      if (!expected.views.has(key)) return `unexpected view ${key}`;
    if (Verification.#canonical(expected.opaque) !== Verification.#canonical(actual.opaque))
      return "content the modeler doesn't read";
    return "relationships";
  }

  static #implied(
    workspace: Workspace,
    rename: (id: ElementId | undefined) => ElementId | undefined,
  ): Pair[] {
    return workspace.relationships
      .filter((relationship) => relationship.implied)
      .map((relationship) => ({
        sourceId: rename(relationship.sourceId) as ElementId,
        destinationId: rename(relationship.destinationId) as ElementId,
        description: relationship.description,
        impliedBy: relationship.impliedBy,
      }));
  }

  static #selfAndAncestors(workspace: Workspace, id: ElementId): Set<ElementId> {
    const result = new Set<ElementId>([id]);
    const parents = new Map(workspace.elements.map((element) => [element.id, element.parentId]));
    for (let current = parents.get(id); current !== undefined; current = parents.get(current))
      result.add(current);
    return result;
  }

  /**
   * Implied relationships may differ only for pairs around an end of a relationship the edit
   * added, removed or changed (SPEC 3.4 step 4); returns whether one appeared that none of
   * `origins` (the created relationships, and those the edit moved) implies.
   */
  #checkImpliedFrame(changes: readonly IdChange[], origins: readonly string[]): boolean {
    const before = this.#before;
    const after = this.#after;
    const rename = Verification.#renamer(changes);
    const key = (pair: Pair) =>
      `${pair.sourceId}\u0000${pair.destinationId}\u0000${pair.description}`;
    const previous = Verification.#implied(before.workspace, rename);
    const next = Verification.#implied(after.workspace, (id) => id);
    const previousKeys = new Set(previous.map(key));
    const nextKeys = new Set(next.map(key));
    const explicitKey = (
      relationship: Workspace["relationships"][number],
      map: (id: ElementId | undefined) => ElementId | undefined,
    ) =>
      Verification.#canonical({
        s: map(relationship.sourceId),
        d: map(relationship.destinationId),
        x: relationship.description,
        t: relationship.technology,
      });
    const explicitBefore = before.workspace.relationships.filter(
      (relationship) => !relationship.implied,
    );
    const explicitAfter = after.workspace.relationships.filter(
      (relationship) => !relationship.implied,
    );
    const beforeSet = new Set(
      explicitBefore.map((relationship) => explicitKey(relationship, rename)),
    );
    const afterSet = new Set(
      explicitAfter.map((relationship) => explicitKey(relationship, (id) => id)),
    );
    const changed = [
      ...explicitBefore
        .filter((relationship) => !afterSet.has(explicitKey(relationship, rename)))
        .map((relationship) => ({
          sourceId: rename(relationship.sourceId) as ElementId,
          destinationId: rename(relationship.destinationId) as ElementId,
          workspace: before.workspace,
          map: rename,
        })),
      ...explicitAfter
        .filter((relationship) => !beforeSet.has(explicitKey(relationship, (id) => id)))
        .map((relationship) => ({
          sourceId: relationship.sourceId,
          destinationId: relationship.destinationId,
          workspace: after.workspace,
          map: (id: ElementId | undefined) => id,
        })),
    ];
    const existing = new Set(after.workspace.elements.map((element) => element.id));
    const allowed = (pair: Pair) =>
      !existing.has(pair.sourceId) ||
      !existing.has(pair.destinationId) ||
      changed.some((relationship) => {
        const sources = new Set([
          ...Verification.#selfAndAncestors(after.workspace, relationship.sourceId),
          ...[...Verification.#selfAndAncestors(before.workspace, relationship.sourceId)].map(
            (id) => rename(id) as ElementId,
          ),
        ]);
        const destinations = new Set([
          ...Verification.#selfAndAncestors(after.workspace, relationship.destinationId),
          ...[...Verification.#selfAndAncestors(before.workspace, relationship.destinationId)].map(
            (id) => rename(id) as ElementId,
          ),
        ]);
        return (
          (sources.has(pair.sourceId) && destinations.has(pair.destinationId)) ||
          (sources.has(pair.destinationId) && destinations.has(pair.sourceId))
        );
      });
    for (const pair of previous) {
      if (!nextKeys.has(key(pair)) && !allowed(pair))
        Verification.#failure(
          `the implied relationship ${pair.sourceId} -> ${pair.destinationId} went`,
        );
    }
    let appeared = false;
    for (const pair of next) {
      if (previousKeys.has(key(pair))) continue;
      if (!allowed(pair))
        Verification.#failure(
          `the implied relationship ${pair.sourceId} -> ${pair.destinationId} appeared`,
        );
      if (pair.impliedBy === undefined || !origins.includes(pair.impliedBy)) appeared = true;
    }
    return appeared;
  }

  /** Throws `EditRefused` when the result fails a check; tells whether an implied relationship appeared. */
  verify(edit: VerifiedEdit, edits?: readonly TextEdit[]): Verified {
    const before = this.#before;
    const after = this.#after;
    const { intent, changes, created } = edit;
    if (!after.ok) {
      const reason = after.diagnostics.find((diagnostic) => diagnostic.rejects);
      Verification.#failure(
        `the result doesn't import: ${reason?.code ?? ""} ${reason?.message ?? ""}`,
      );
    }
    this.#checkNoNewError(changes, edits);
    if (intent.replacesEverything) {
      for (const check of intent.checks) {
        const problem = check(after);
        if (problem !== undefined) Verification.#failure(problem);
      }
      return { appeared: false };
    }
    const expected = this.#expectedDigest(edit);
    const actual = C4Workspace.of(after.workspace).digest();
    if (!sameDigest(expected, actual))
      Verification.#failure(
        `frame condition: ${Verification.#describeDifference(expected, actual)}`,
      );
    const uninterpreted = new UninterpretedFrame(before, after, intent, changes);
    const unread = uninterpreted.difference();
    if (unread !== undefined) Verification.#failure(`frame condition: ${unread}`);
    const appeared = this.#checkImpliedFrame(changes, [
      ...created.relationships,
      ...intent.impliedFrom,
    ]);
    uninterpreted.checkUncheckedAnimations();
    for (const check of intent.checks) {
      const problem = check(after);
      if (problem !== undefined) Verification.#failure(problem);
    }
    return { appeared };
  }
}

type Pair = {
  readonly sourceId: ElementId;
  readonly destinationId: ElementId;
  readonly description: string;
  readonly impliedBy: string | undefined;
};
