import { C4_COLOUR_STYLES } from "@miragon/c4-schema-model";
import { type Written, Placement } from "./place.js";
import { DslValue } from "./write.js";

/**
 * What every view the modeler writes gets, the values it draws drafts with (SPEC 3.5 rule 5,
 * 4.4): Structurizr ignores the layout properties and lays the view out itself instead of stacking
 * every element at 0,0, and a bare `autoLayout tb` would read 6.2.4's 100 / 50 px defaults.
 */
export const NEW_VIEW_AUTO_LAYOUT = "tb 300 160";

/** The skeleton of a new workspace below its `workspace` statement. */
export class WorkspaceSkeleton {
  readonly #head: string;

  /** `head` is the `workspace` statement with its name, if it has one. */
  constructor(head: string) {
    this.#head = head;
  }

  /**
   * The empty workspace of New diagram and of the first edit of a blank file: no element, so its
   * implicit landscape view shows the empty-file hint, and the C4 colours, which every element
   * drawn into it takes, as every modeler of the suite shows its notation's colours from the start.
   */
  static blank(): WorkspaceSkeleton {
    return new WorkspaceSkeleton("workspace");
  }

  /**
   * The skeleton of a workspace named by a title, written as Workspace settings writes it
   * (`workspace "<name>" {`): the title becomes one line that a quoted token holds, and a blank
   * one gives no name, the `blank()` workspace. The text is the document, so a save keeps it as
   * it is.
   */
  static titled(title: string): WorkspaceSkeleton {
    const name = WorkspaceSkeleton.#representableName(WorkspaceSkeleton.#oneLineTitle(title));
    return new WorkspaceSkeleton(
      name === "" ? "workspace" : `workspace ${new DslValue(name).quoted()}`,
    );
  }

  text(): string {
    const workspace = Placement.block(this.#head, [
      Placement.block("model", []),
      Placement.block("views", [WorkspaceSkeleton.#c4ColourStyles()]),
    ]);
    return `${Placement.render(workspace, "", "    ", "\n")}\n`;
  }

  /**
   * The `styles` block "Apply C4 colours" writes into an empty `views` block, so that edit changes
   * nothing on a new workspace.
   */
  static #c4ColourStyles(): Written {
    return Placement.block(
      "styles",
      C4_COLOUR_STYLES.map((style) =>
        Placement.block(`element ${new DslValue(style.tag).quoted()}`, [
          Placement.oneLine(`background ${new DslValue(style.background).quoted()}`),
          Placement.oneLine(`color ${new DslValue(style.color).quoted()}`),
          Placement.oneLine(`stroke ${new DslValue(style.stroke).quoted()}`),
        ]),
      ),
    );
  }

  /**
   * A title is one line of text: each run of white space, control characters (line breaks, U+2028
   * and U+2029 among them) and halves of a broken surrogate pair becomes one space, and the ends
   * go. A file on disk could not hold half a surrogate pair.
   */
  static #oneLineTitle(title: string): string {
    return title.replace(/[\s\p{Cc}\p{Cs}]+/gu, " ").trim();
  }

  /**
   * The name as a quoted token can hold it (`unrepresentable` in `write.ts`): a backslash before
   * `n`, before a quote or at the end becomes U+FF3C, and the `$` of a `${…}` becomes U+FF04, so
   * Structurizr reads neither as an escape or a constant. A name the statement would read as syntax
   * (`SYNTAX_NAMES`) gets a look-alike as well.
   */
  static #representableName(name: string): string {
    const held = name
      .replace(/\\(?=n|"|$)/g, "\uFF3C")
      .replace(/\$(?=\{[a-zA-Z0-9\-_.]+?\})/g, "\uFF04");
    return SYNTAX_NAMES.get(held) ?? held;
  }
}

/**
 * Names the `workspace` statement reads as syntax, not as a name, although they are quoted: `=`
 * makes it an assignment, `extends` makes it `workspace extends <file|url>`. Each gets its first
 * character in full width.
 */
const SYNTAX_NAMES: ReadonlyMap<string, string> = new Map([
  ["=", "\uFF1D"],
  ["extends", "\uFF45xtends"],
]);
