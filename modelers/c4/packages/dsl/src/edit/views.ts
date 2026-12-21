/*
 * The view side of the edit layer: the skeleton blocks, materializing implicit views and drafts
 * (SPEC 4.2), generated keys written into keyless heads, pinning (3.6), the layout properties
 * (3.5 rule 8), include and exclude (rule 6), titles and descriptions (rule 7), and the view
 * operations of 4.6.
 */
import {
  defaultSize,
  deriveIdentifier,
  elementLayoutKey,
  encodeElementLayout,
  relationshipLayoutKey,
  resolveElementStyle,
  type Box,
  type ElementId,
  type StaticViewType,
  type ViewEntry,
  type ViewKey,
} from "@miragon/c4-schema-model";
import type { ViewSite } from "../semantic/index.js";
import type { Statement, TextEdit } from "../types.js";
import type { Draft } from "./draft.js";
import { Identifiers } from "./identifiers.js";
import { Placement, type Written } from "./place.js";
import { EditRefused } from "./refusal.js";
import { NEW_VIEW_AUTO_LAYOUT, WorkspaceSkeleton } from "./skeleton.js";
import { MODELER_PREFIX, ViewProperties } from "./viewProperties.js";
import { DslValue, VIEW_KEYWORD } from "./write.js";

const ELEMENT_LAYOUT_PREFIX = "c4modeler.element.";
const STATIC_TYPES: ReadonlySet<string> = new Set([
  "systemLandscape",
  "systemContext",
  "container",
  "component",
]);

export interface ViewToWrite {
  readonly type: StaticViewType;
  readonly scopeId: ElementId | undefined;
  readonly key: ViewKey;
  readonly title?: string;
}

export class ViewEdits {
  constructor(private readonly draft: Draft) {}

  /**
   * The workspace block; whitespace-only text becomes the new-workspace skeleton first (SPEC 3.5
   * rule 5), whose C4 colours are styles the edit adds.
   */
  ensureWorkspace(): Statement {
    if (this.draft.text.trim() === "") {
      this.draft.intent.allowStyleChanges();
      this.draft.replaceText(WorkspaceSkeleton.blank().text());
    }
    const statement = this.draft.sources.workspace().statement;
    if (statement === undefined)
      EditRefused.refuse("not-allowed", "There is no workspace block to write into.");
    if (statement.block === undefined) {
      if (!Placement.canOpenInPlace(statement))
        EditRefused.refuse("not-allowed", "The workspace line can't be opened.");
      this.draft.apply([
        {
          start: statement.head.end,
          end: statement.range.end,
          insert: ` {${this.draft.lineBreak}${statement.indent}}`,
        },
      ]);
    }
    return this.draft.sources.workspace().statement as Statement;
  }

  /** The `model` block, created after the workspace's leading statements when missing. */
  ensureModel(): Statement {
    const workspace = this.ensureWorkspace();
    const existing = this.draft.sources.modelBlock();
    if (existing?.block) return existing;
    if (existing) EditRefused.refuse("not-allowed", "The model line has no block to write into.");
    ViewEdits.#refuseWhenIncluded(this.draft, workspace, "model");
    const views = this.draft.sources.viewsBlock();
    const children = Placement.codeChildren(workspace);
    const model = Placement.block("model", []);
    if (views !== undefined) {
      const before = children[children.indexOf(views) - 1];
      this.draft.apply([
        before === undefined
          ? new Placement(this.draft).insertFirstChild(workspace, [model])
          : new Placement(this.draft).insertAfter(before, [model]),
      ]);
    } else {
      this.draft.apply([new Placement(this.draft).insertLastChild(workspace, [model])]);
    }
    return this.draft.sources.modelBlock() as Statement;
  }

  /** The `views` block, created after the model block (one blank line before it) when missing. */
  ensureViews(): Statement {
    const written = this.draft.sources.viewsBlock();
    if (written?.block) return written;
    const model = this.ensureModel();
    const existing = this.draft.sources.viewsBlock();
    if (existing?.block) return existing;
    if (existing) EditRefused.refuse("not-allowed", "The views line has no block to write into.");
    ViewEdits.#refuseWhenIncluded(this.draft, this.ensureWorkspace(), "views");
    const text = Placement.render(
      Placement.block("views", []),
      model.indent,
      this.draft.indentUnit,
      this.draft.lineBreak,
    );
    this.draft.apply([
      {
        start: model.range.end,
        end: model.range.end,
        insert: `${this.draft.lineBreak}${this.draft.lineBreak}${text}`,
      },
    ]);
    return this.draft.sources.viewsBlock() as Statement;
  }

  /** View statements (SPEC 3.5 rule 5): after the last view of the type, else the last static view, else first. */
  writeViews(views: readonly ViewToWrite[]): void {
    if (views.length === 0) return;
    new Identifiers(this.draft).ensureIdentifiers(
      views.flatMap((view) => (view.scopeId === undefined ? [] : [view.scopeId])),
    );
    const statementOf = (view: ViewToWrite) =>
      ViewEdits.#viewStatement(view.type, view.scopeId, view.key, view.title);
    const viewsBlock = this.ensureViews();
    if (this.draft.workspace.views.length === 0) {
      this.draft.apply([
        new Placement(this.draft).insertFirstChild(viewsBlock, views.map(statementOf)),
      ]);
      return;
    }
    for (const view of views) {
      const written = this.draft.workspace.views;
      const statementFor = (key: ViewKey) => this.draft.sources.viewSite(key)?.statement;
      const sameType = written.filter((definition) => definition.type === view.type).at(-1);
      const anyStatic = written.filter((definition) => STATIC_TYPES.has(definition.type)).at(-1);
      const anchor = statementFor(sameType?.key ?? anyStatic?.key ?? "");
      const container = this.draft.sources.viewsBlock() as Statement;
      this.draft.apply([
        anchor === undefined || this.draft.sources.parentOf(anchor) !== container
          ? new Placement(this.draft).insertFirstChild(container, [statementOf(view)])
          : new Placement(this.draft).insertAfter(anchor, [statementOf(view)]),
      ]);
    }
  }

  /**
   * Writes the view when it is implicit or a draft (SPEC 4.2): the first view written into a
   * workspace without views brings every implicit view of the parse before the edit along.
   */
  materialize(key: ViewKey): void {
    const entry = this.draft.view(key);
    if (entry === undefined)
      EditRefused.refuse("view-not-editable", "This view isn't in the file.");
    if (entry.state === "written") return;
    if (!entry.editable)
      EditRefused.refuse("view-not-editable", "This view can't be edited on the canvas.");
    const implicit = this.draft
      .catalog()
      .list()
      .filter((view) => view.state === "implicit");
    const targets: ViewEntry[] =
      entry.state === "implicit"
        ? implicit
        : this.draft.workspace.views.length === 0
          ? [...implicit, entry]
          : [entry];
    this.writeViews(
      targets.map((target) => ({
        type: target.type as StaticViewType,
        scopeId: target.scopeId,
        key: target.key,
      })),
    );
  }

  /** `systemContext s {` becomes `systemContext s "SystemContext-001" {`: the key it already has (SPEC 3.4 step 1). */
  writeGeneratedKey(key: ViewKey): void {
    const site = this.draft.sources.viewSite(key);
    if (site === undefined || !site.keyGenerated) return;
    // A keyless head ends where its key would go: after the scope, a deployment view's
    // environment, a filtered view's tags.
    const anchor = site.statement.tokens.at(-1);
    if (anchor === undefined) return;
    const afterAnchor = anchor.range.end;
    this.draft.apply([
      { start: afterAnchor, end: afterAnchor, insert: ` ${new DslValue(key).quoted()}` },
    ]);
  }

  /** The view written, keyed and editable: what every operation that writes into a view first does. */
  prepareView(key: ViewKey): ViewSite {
    const entry = this.draft.view(key);
    if (entry === undefined)
      EditRefused.refuse("view-not-editable", "This view isn't in the file.");
    if (!entry.editable) {
      EditRefused.refuse(
        "view-not-editable",
        "This view can't be edited on the canvas. Edit it in the text.",
      );
    }
    this.materialize(key);
    this.writeGeneratedKey(key);
    const site = this.draft.sources.viewSite(key);
    if (site === undefined)
      EditRefused.refuse("verification-failed", "The view could not be written.");
    return site;
  }

  /** `x,y`, or `x,y,w,h` when the size is not the default of the element's resolved shape (SPEC 3.6). */
  encodeBox(id: ElementId, box: Box): string {
    const element = this.draft.element(id);
    if (element === undefined) return encodeElementLayout({ x: box.x, y: box.y });
    const style = resolveElementStyle(element, this.draft.workspace.styles);
    const shapeSize = defaultSize(style.shape);
    const width = ViewEdits.#roundHalfAway(style.width ?? shapeSize.width);
    const height = ViewEdits.#roundHalfAway(style.height ?? shapeSize.height);
    const sameSize =
      ViewEdits.#roundHalfAway(box.width) === width &&
      ViewEdits.#roundHalfAway(box.height) === height;
    return encodeElementLayout(
      sameSize
        ? { x: box.x, y: box.y }
        : { x: box.x, y: box.y, width: box.width, height: box.height },
    );
  }

  isPinned(key: ViewKey): boolean {
    const definition = this.draft.workspace.views.find((view) => view.key === key);
    return Object.keys(definition?.properties ?? {}).some((name) =>
      name.startsWith(ELEMENT_LAYOUT_PREFIX),
    );
  }

  /**
   * The first edit that changes a view's geometry or graph first writes the box of every element
   * the user sees there, so nothing jumps afterwards (SPEC 3.6). In a view pinned already, every
   * later such edit writes the box of each element still without one (added in the text, or
   * placed by `placeUnplaced`): its place depends on the graph, so the next relationship would move
   * it.
   */
  pin(key: ViewKey, leaveOut: ReadonlySet<ElementId> = new Set()): void {
    if (this.draft.sources.viewSite(key) === undefined) return;
    const stored = this.isPinned(key)
      ? (this.draft.workspace.views.find((view) => view.key === key)?.properties ?? {})
      : {};
    const members = this.draft.members(key);
    const ids = (members?.elements ?? []).filter(
      (id) =>
        this.draft.context.boxes.has(id) &&
        !leaveOut.has(id) &&
        stored[elementLayoutKey(id)] === undefined,
    );
    if (ids.length === 0) return;
    new Identifiers(this.draft).ensureIdentifiers(ids);
    const changes = new Map<string, string | null>();
    for (const id of ids) {
      changes.set(
        elementLayoutKey(id),
        this.encodeBox(id, this.draft.context.boxes.get(id) as Box),
      );
    }
    this.setViewProperties(key, changes);
  }

  /** See `ViewProperties.set`. */
  setViewProperties(key: ViewKey, changes: ReadonlyMap<string, string | null>): void {
    new ViewProperties(this.draft).set(key, changes);
  }

  /** The written view whose block holds a statement. */
  viewKeyOf(statement: Statement): ViewKey | undefined {
    for (
      let node: Statement | undefined = statement;
      node !== undefined;
      node = this.draft.sources.parentOf(node)
    ) {
      if (this.draft.sources.roleOf(node) !== "view") continue;
      return this.draft.workspace.views.find(
        (view) => this.draft.sources.viewSite(view.key)?.statement === node,
      )?.key;
    }
    return undefined;
  }

  /** Removes every `c4modeler.*` key of a view ("Lay out automatically", SPEC 4.4). */
  clearLayout(key: ViewKey): void {
    const site = this.draft.sources.viewSite(key);
    if (site === undefined) return;
    const names = site.propertiesBlocks.flatMap((properties) =>
      properties.entries
        .filter((entry) => entry.key.startsWith(MODELER_PREFIX))
        .map((entry) => entry.key),
    );
    this.setViewProperties(key, new Map(names.map((name) => [name, null])));
  }

  /**
   * Names an unnamed relationship (SPEC 3.6): `deriveIdentifier("<src> to <dst>")` written before
   * its statement, its layout keys follow in every view, and the canvas key change is reported.
   * `ends` derives the name from other ends: those a move is about to give it.
   */
  nameRelationship(
    canvasKey: string,
    ends?: { readonly sourceId: ElementId; readonly destinationId: ElementId },
  ): string {
    const relationship = this.draft.relationship(canvasKey);
    if (relationship === undefined || relationship.implied) {
      EditRefused.refuse("not-allowed", "This relationship can't be named.");
    }
    if (relationship.identifier !== undefined) return relationship.identifier;
    if (relationship.bulk)
      EditRefused.refuse(
        "field-not-editable",
        "Set by a !relationships statement. Edit the text instead.",
      );
    const site = this.draft.sources.relationshipSite(canvasKey);
    const first = site?.statement.tokens[0];
    if (site === undefined || first === undefined) {
      EditRefused.refuse("not-allowed", "This relationship can't be named.");
    }
    const named = ends ?? relationship;
    const identifier = deriveIdentifier(
      `${named.sourceId} to ${named.destinationId}`,
      "custom",
      new Identifiers(this.draft).identifierRegister(),
      "flat",
    );
    const oldKey = relationship.key;
    const unnamedSiblings = () =>
      this.draft.workspace.relationships
        .filter(
          (other) =>
            !other.implied &&
            other.identifier === undefined &&
            other.sourceId === relationship.sourceId &&
            other.destinationId === relationship.destinationId,
        )
        .map((other) => other.canvasKey);
    const siblingsBefore = unnamedSiblings().filter((key) => key !== canvasKey);
    this.draft.apply([
      { start: first.range.start, end: first.range.start, insert: `${identifier} = ` },
    ]);
    this.draft.rename({ kind: "relationship", from: canvasKey, to: identifier });
    // The other unnamed ones of an ambiguous pair are renumbered, or lose the `#n` when one is left.
    unnamedSiblings().forEach((key, index) => {
      const before = siblingsBefore[index];
      if (before !== undefined && before !== key)
        this.draft.rename({ kind: "relationship", from: before, to: key });
    });
    if (oldKey !== undefined)
      this.renameLayoutKeys(relationshipLayoutKey(oldKey), relationshipLayoutKey(identifier));
    return identifier;
  }

  /** A layout key renamed in every view that holds it. */
  renameLayoutKeys(from: string, to: string): void {
    for (const view of this.draft.workspace.views) {
      if (view.properties[from] !== undefined)
        this.renameViewProperties(view.key, new Map([[from, to]]));
    }
  }

  /**
   * Property keys renamed: the key tokens in place when the `c4modeler.*` lines stay in ascending
   * order and each key sits once in the last block, so a rename stays a one-token diff; otherwise
   * the lines move to their sorted places (rule 8).
   */
  renameViewProperties(key: ViewKey, renames: ReadonlyMap<string, string>): void {
    const site = this.draft.sources.viewSite(key);
    const definition = this.draft.workspace.views.find((view) => view.key === key);
    if (site === undefined || definition === undefined) return;
    const present = [...renames].filter(([from]) => definition.properties[from] !== undefined);
    if (present.length === 0) return;
    const blocks = site.propertiesBlocks;
    const entries = blocks.at(-1)?.entries ?? [];
    const keys = entries.map((entry) => entry.key);
    const renamedKeys = entries
      .filter((entry) => entry.key.startsWith(MODELER_PREFIX))
      .map((entry) => renames.get(entry.key) ?? entry.key);
    const inPlace =
      present.every(([from, to]) => {
        const once = keys.filter((name) => name === from).length === 1;
        const earlier = blocks
          .slice(0, -1)
          .some((block) => block.entries.some((entry) => entry.key === from));
        return once && !earlier && !keys.includes(to);
      }) &&
      renamedKeys.every((name, index) => index === 0 || (renamedKeys[index - 1] as string) < name);
    if (!inPlace) {
      const changes = new Map<string, string | null>();
      for (const [from, to] of present) {
        changes.set(from, null);
        changes.set(to, definition.properties[from] as string);
      }
      this.setViewProperties(key, changes);
      return;
    }
    this.draft.touch(key);
    const edits: TextEdit[] = [];
    for (const entry of entries) {
      const to = renames.get(entry.key);
      const token = entry.statement.tokens[0];
      if (to !== undefined && token !== undefined)
        edits.push(Placement.replaceToken(token, new DslValue(to).quoted()));
    }
    this.draft.apply(edits);
  }

  /** Rule 7: the last title statement, else a new one after the view's last content statement. */
  setTitle(key: ViewKey, title: string | null): void {
    this.draft.touch(key);
    const site = this.draft.sources.viewSite(key) as ViewSite;
    if (title === null) {
      this.draft.apply(Placement.removals(this.draft.text, site.titleStatements));
      return;
    }
    const last = site.titleStatements.at(-1);
    if (last !== undefined) {
      this.writeValueToken(last, 1, title);
      return;
    }
    ViewEdits.insertViewChild(
      this.draft,
      site,
      Placement.oneLine(`title ${new DslValue(title).quoted()}`),
    );
  }

  /** Rule 7: the effective source of the description (the last writer), never a new positional token. */
  setDescription(key: ViewKey, description: string | null): void {
    this.draft.touch(key);
    const site = this.draft.sources.viewSite(key) as ViewSite;
    const positional =
      site.positionalDescriptionToken === undefined
        ? undefined
        : site.statement.tokens[site.positionalDescriptionToken];
    if (description === null) {
      const edits: TextEdit[] = [
        ...Placement.removals(this.draft.text, site.descriptionStatements),
      ];
      if (positional !== undefined) {
        const lastToken = site.statement.tokens.at(-1) === positional;
        edits.push(
          lastToken
            ? Placement.removeToken(this.draft.text, positional)
            : Placement.replaceToken(positional, '""'),
        );
      }
      this.draft.apply(edits);
      return;
    }
    const last = site.descriptionStatements.at(-1);
    if (last !== undefined) {
      this.writeValueToken(last, 1, description);
      return;
    }
    if (positional !== undefined) {
      this.writeValueToken(site.statement, site.positionalDescriptionToken as number, description);
      return;
    }
    ViewEdits.insertViewChild(
      this.draft,
      site,
      Placement.oneLine(`description ${new DslValue(description).quoted()}`),
    );
  }

  /** A value token rewritten in place, as a text block when it is one. */
  writeValueToken(statement: Statement, index: number, value: string): void {
    const token = statement.tokens[index];
    if (token === undefined)
      EditRefused.refuse("verification-failed", "The value's token is missing.");
    if (token.value === value && !token.substitutes) return;
    const raw = token.textBlock
      ? new DslValue(value).textBlock(this.draft.text, token, this.draft.lineBreak)
      : new DslValue(value).quoted();
    this.draft.apply([Placement.replaceToken(token, raw)]);
  }

  /** Layout keys of the elements and relationships among `ids` and `relationships` removed from a view. */
  removeLayoutKeys(
    key: ViewKey,
    ids: readonly ElementId[],
    relationships: readonly string[],
  ): void {
    const definition = this.draft.workspace.views.find((view) => view.key === key);
    if (definition === undefined) return;
    const names = [
      ...ids.map(elementLayoutKey),
      ...relationships.map(relationshipLayoutKey),
    ].filter((name) => definition.properties[name] !== undefined);
    this.setViewProperties(key, new Map(names.map((name) => [name, null])));
  }

  /**
   * An `!include` in the workspace block may bring the model or the views block, and Structurizr
   * refuses a second one, so the modeler doesn't add its own next to an included file.
   */
  static #refuseWhenIncluded(draft: Draft, workspace: Statement, keyword: "model" | "views"): void {
    const included = Placement.statementChildren(workspace).some(
      (child) => draft.sources.roleOf(child) === "includeFile",
    );
    if (!included) return;
    EditRefused.refuse(
      "not-allowed",
      `The ${keyword} may come from a file the workspace includes, which the modeler doesn't read. Add this in the text instead.`,
    );
  }

  /** `<keyword> [<scope>] "<key>" { include * autoLayout tb 300 160 [title] }` */
  static #viewStatement(
    type: StaticViewType,
    scopeReference: string | undefined,
    key: ViewKey,
    title?: string,
  ): Written {
    const head = [
      VIEW_KEYWORD[type],
      ...(scopeReference === undefined ? [] : [scopeReference]),
      new DslValue(key).quoted(),
    ];
    return Placement.block(head.join(" "), [
      Placement.oneLine("include *"),
      Placement.oneLine(`autoLayout ${NEW_VIEW_AUTO_LAYOUT}`),
      ...(title === undefined ? [] : [Placement.oneLine(`title ${new DslValue(title).quoted()}`)]),
    ]);
  }

  static #roundHalfAway(value: number): number {
    const rounded = Math.sign(value) * Math.round(Math.abs(value));
    return rounded === 0 ? 0 : rounded;
  }

  /** The view's include and exclude statements, in order. */
  static contentStatements(site: ViewSite): Statement[] {
    return site.contents.map((content) => content.statement);
  }

  /** After the view's last include, exclude, autoLayout, animation or default statement, else first. */
  static insertViewChild(draft: Draft, site: ViewSite, line: Written): void {
    const candidates = [
      ...ViewEdits.contentStatements(site),
      ...site.autoLayoutStatements,
      ...site.animations,
      ...site.defaultStatements,
      ...site.titleStatements,
      ...site.descriptionStatements,
    ].filter((statement) => draft.sources.parentOf(statement) === site.statement);
    const anchor = candidates.sort((left, right) => left.range.start - right.range.start).at(-1);
    const edit = new Placement(draft).addChildren(site.statement, [line], anchor ?? "first");
    if (edit === undefined) EditRefused.refuse("not-allowed", "This view's line can't be opened.");
    draft.apply([edit]);
  }
}
