/*
 * The working copy of one edit (SPEC 3.4): every step plans its text edits against the current
 * text and parse, applies them and parses again, so the next step reads the statements the
 * previous one wrote. The outcome's edits are the minimal diff of the original and the final text.
 */
import {
  C4Workspace,
  type ElementId,
  type ModelElement,
  type Relationship,
  type ViewCatalog,
  type ViewEntry,
  type ViewKey,
  type ViewMembers,
  type Workspace,
} from "@miragon/c4-schema-model";
import { parseWorkspace } from "../parse.js";
import { type SemanticSources, SourceIndexing } from "../semantic/index.js";
import type { EditContext, EditNotice, IdChange, ParseResult, TextEdit } from "../types.js";
import { EditRefused } from "./refusal.js";
import { TextEdits } from "./textEdits.js";
import { Intent } from "./intent.js";

export class Draft {
  private current: ParseResult;
  private currentSources: SemanticSources;
  readonly #idChanges: IdChange[] = [];
  readonly #notices = new Set<EditNotice>();
  readonly #fresh: Set<ElementId>;
  readonly #createdElements: ElementId[] = [];
  readonly #createdRelationships: string[] = [];
  #chosenView: ViewKey | undefined;
  /** What the operation means to change, for the frame condition. */
  readonly intent = new Intent();

  constructor(
    readonly original: ParseResult,
    readonly context: EditContext,
  ) {
    this.current = original;
    this.currentSources = Draft.#sourcesOf(original);
    this.#fresh = new Set(context.fresh);
  }

  get idChanges(): readonly IdChange[] {
    return this.#idChanges;
  }

  get notices(): ReadonlySet<EditNotice> {
    return this.#notices;
  }

  /** Palette creates that keep their random identifier until their first name. */
  get fresh(): ReadonlySet<ElementId> {
    return this.#fresh;
  }

  get created(): {
    readonly elements: readonly ElementId[];
    readonly relationships: readonly string[];
  } {
    return { elements: this.#createdElements, relationships: this.#createdRelationships };
  }

  /** The view the outcome names when the operation chooses it (createView). */
  get chosenView(): ViewKey | undefined {
    return this.#chosenView;
  }

  chooseView(key: ViewKey): void {
    this.#chosenView = key;
  }

  notice(notice: EditNotice): void {
    this.#notices.add(notice);
  }

  createdElement(id: ElementId, fresh: boolean): void {
    this.#createdElements.push(id);
    if (fresh) this.#fresh.add(id);
  }

  createdRelationship(key: string): void {
    this.#createdRelationships.push(key);
  }

  /** The element got its first name, or left the model: its identifier is no longer fresh. */
  named(id: ElementId): void {
    this.#fresh.delete(id);
  }

  get parse(): ParseResult {
    return this.current;
  }

  get text(): string {
    return this.current.text;
  }

  get workspace(): Workspace {
    return this.current.workspace;
  }

  get sources(): SemanticSources {
    return this.currentSources;
  }

  get lineBreak(): string {
    return this.current.cst.lineBreak;
  }

  get indentUnit(): string {
    return this.current.cst.indentUnit;
  }

  /** Applies edits against the current text and parses the result. */
  apply(edits: readonly TextEdit[]): void {
    const meaningful = edits.filter((edit) => edit.start !== edit.end || edit.insert !== "");
    if (meaningful.length === 0) return;
    this.replaceText(new TextEdits(this.current.text).apply(meaningful));
  }

  replaceText(text: string): void {
    if (text === this.current.text) return;
    this.current = parseWorkspace(text);
    this.currentSources = Draft.#sourcesOf(this.current);
  }

  catalog(): ViewCatalog {
    return C4Workspace.of(this.current.workspace).catalog();
  }

  element(id: ElementId): ModelElement | undefined {
    return this.current.workspace.elements.find((element) => element.id === id);
  }

  requireElement(id: ElementId): ModelElement {
    return (
      this.element(id) ??
      EditRefused.refuse("not-allowed", `There is no element ${id} in the model.`)
    );
  }

  relationship(key: string): Relationship | undefined {
    return this.current.workspace.relationships.find(
      (relationship) => relationship.canvasKey === key || relationship.key === key,
    );
  }

  view(key: ViewKey): ViewEntry | undefined {
    return this.catalog().resolve(key);
  }

  members(key: ViewKey): ViewMembers | undefined {
    const entry = this.view(key);
    return entry && C4Workspace.of(this.current.workspace).members(entry);
  }

  rename(change: IdChange): void {
    this.#idChanges.push(change);
  }

  /** The canvas key a relationship of the original text has now, after the renames so far. */
  relationshipKeyNow(original: string): string {
    let current = original;
    for (const change of this.#idChanges) {
      if (change.kind === "relationship" && change.from === current) current = change.to;
    }
    return current;
  }

  /** A written view the operation writes into: the frame condition lets it differ. */
  touch(key: ViewKey): void {
    this.intent.touchView(key);
  }

  static #sourcesOf(parse: ParseResult): SemanticSources {
    const sources = SourceIndexing.semanticSources(parse.sources);
    if (sources === undefined) throw new Error("a parse of another reader has no source index");
    return sources;
  }
}
