/*
 * Element styles the modeler writes (SPEC 3.5 rule 10): "Apply C4 colours" and the Database
 * entry's cylinder. An existing light or unscoped block for the tag gets the properties set in
 * place and the missing ones appended; a new block goes at the end of `styles`, a new `styles`
 * block at the end of `views`. Idempotent.
 */
import { C4_COLOUR_STYLES } from "@miragon/c4-schema-model";
import type { Statement, TextEdit } from "../types.js";
import type { Draft } from "./draft.js";
import { Placement } from "./place.js";
import { ViewEdits } from "./views.js";
import { DslValue } from "./write.js";

interface StyleProperty {
  /** Lower-case names that set it, the first the one written. */
  readonly names: readonly string[];
  readonly raw: string;
  /** The value as compared: colours ignore case. */
  readonly value: string;
}

export class StyleEdits {
  constructor(private readonly draft: Draft) {}

  /** "Apply C4 colours": the contrast-tuned classic palette as tag styles (SPEC 6.4). */
  applyC4Colours(): void {
    for (const style of C4_COLOUR_STYLES) {
      StyleEdits.#setElementStyle(this.draft, style.tag, [
        StyleEdits.#colour(["background"], style.background),
        StyleEdits.#colour(["color", "colour"], style.color),
        StyleEdits.#colour(["stroke"], style.stroke),
      ]);
    }
  }

  /** The Database entry's style, when the workspace has none for the tag (SPEC 5.1). */
  addDatabaseStyle(): void {
    if (this.draft.workspace.styles.elements.some((style) => style.tag === "Database")) return;
    this.draft.intent.allowStyleChanges();
    StyleEdits.#setElementStyle(this.draft, "Database", [
      { names: ["shape"], raw: "cylinder", value: "cylinder" },
    ]);
  }

  static #stylesBlock(draft: Draft): Statement {
    const existing = draft.sources.stylesBlock();
    if (existing?.block) return existing;
    const views = new ViewEdits(draft).ensureViews();
    draft.apply([new Placement(draft).insertLastChild(views, [Placement.block("styles", [])])]);
    return draft.sources.stylesBlock() as Statement;
  }

  static #elementStyle(draft: Draft, tag: string): Statement | undefined {
    const styles = draft.sources
      .styles()
      .filter(
        (style) => style.type === "elementStyle" && style.tag === tag && style.scheme !== "dark",
      );
    return (styles.find((style) => style.scheme === undefined) ?? styles[0])?.statement;
  }

  /**
   * Sets the properties of the element style for `tag`, creating the block when there is none. A
   * blank text becomes the new workspace first, so the styles it brings count as existing ones.
   */
  static #setElementStyle(draft: Draft, tag: string, properties: readonly StyleProperty[]): void {
    new ViewEdits(draft).ensureWorkspace();
    const existing = StyleEdits.#elementStyle(draft, tag);
    if (existing === undefined) {
      const styles = StyleEdits.#stylesBlock(draft);
      const lines = properties.map((property) =>
        Placement.oneLine(`${property.names[0]} ${property.raw}`),
      );
      draft.apply([
        new Placement(draft).insertLastChild(styles, [
          Placement.block(`element ${new DslValue(tag).quoted()}`, lines),
        ]),
      ]);
      return;
    }
    const children = Placement.statementChildren(existing);
    const edits: TextEdit[] = [];
    const missing: StyleProperty[] = [];
    for (const property of properties) {
      const statement = children
        .filter((child) => property.names.includes(child.tokens[0]?.value.toLowerCase() ?? ""))
        .at(-1);
      const token = statement?.tokens[1];
      if (statement === undefined || token === undefined) missing.push(property);
      else if (token.value.toLowerCase() !== property.value.toLowerCase())
        edits.push(Placement.replaceToken(token, property.raw));
    }
    if (missing.length > 0) {
      if (existing.block === undefined) return;
      edits.push(
        new Placement(draft).insertLastChild(
          existing,
          missing.map((property) => Placement.oneLine(`${property.names[0]} ${property.raw}`)),
        ),
      );
    }
    draft.apply(edits);
  }

  static #colour(names: readonly string[], value: string): StyleProperty {
    return { names, raw: new DslValue(value).quoted(), value };
  }
}
