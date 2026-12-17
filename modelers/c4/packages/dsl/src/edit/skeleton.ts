import { C4_COLOUR_STYLES, type StaticViewType, type ViewKey } from "@miragon/c4-schema-model";
import { block, oneLine, render, type Written } from "./place.js";
import { quote, VIEW_KEYWORD } from "./write.js";

/**
 * What every view the modeler writes gets, the values it draws drafts with (SPEC 3.5 rule 5,
 * 4.4): Structurizr ignores the layout properties and lays the view out itself instead of stacking
 * every element at 0,0, and a bare `autoLayout tb` would read 6.2.4's 100 / 50 px defaults.
 */
export const NEW_VIEW_AUTO_LAYOUT = "tb 300 160";

/**
 * The `styles` block "Apply C4 colours" writes into an empty `views` block, so that edit changes
 * nothing on a new workspace.
 */
function c4ColourStyles(): Written {
  return block(
    "styles",
    C4_COLOUR_STYLES.map((style) =>
      block(`element ${quote(style.tag)}`, [
        oneLine(`background ${quote(style.background)}`),
        oneLine(`color ${quote(style.color)}`),
        oneLine(`stroke ${quote(style.stroke)}`),
      ]),
    ),
  );
}

/** The skeleton below `head`, the `workspace` statement with its name, if it has one. */
function workspaceText(head: string): string {
  const workspace = block(head, [block("model", []), block("views", [c4ColourStyles()])]);
  return `${render(workspace, "", "    ", "\n")}\n`;
}

/**
 * The empty workspace of New diagram and of the first edit of a blank file: no element, so its
 * implicit landscape view shows the empty-file hint, and the C4 colours, which every element
 * drawn into it takes, as every modeler of the suite shows its notation's colours from the start.
 */
export function newWorkspaceText(): string {
  return workspaceText("workspace");
}

/**
 * A title is one line of text: each run of white space, control characters (line breaks, U+2028
 * and U+2029 among them) and halves of a broken surrogate pair becomes one space, and the ends
 * go. A file on disk could not hold half a surrogate pair.
 */
function oneLineTitle(title: string): string {
  return title.replace(/[\s\p{Cc}\p{Cs}]+/gu, " ").trim();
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

/**
 * The name as a quoted token can hold it (`unrepresentable` in `write.ts`): a backslash before
 * `n`, before a quote or at the end becomes U+FF3C, and the `$` of a `${…}` becomes U+FF04, so
 * Structurizr reads neither as an escape or a constant. A name the statement would read as syntax
 * (`SYNTAX_NAMES`) gets a look-alike as well.
 */
function representableName(name: string): string {
  const held = name
    .replace(/\\(?=n|"|$)/g, "\uFF3C")
    .replace(/\$(?=\{[a-zA-Z0-9\-_.]+?\})/g, "\uFF04");
  return SYNTAX_NAMES.get(held) ?? held;
}

/**
 * The text of a new, empty workspace with this title as its name: `newWorkspaceText()` with the
 * name written as Workspace settings writes it (`workspace "<name>" {`), and without one for a blank
 * title. The text is the document, so a save keeps it as it is. The title becomes one line that a
 * quoted token holds.
 */
export function newModelText(title: string): string {
  const name = representableName(oneLineTitle(title));
  return workspaceText(name === "" ? "workspace" : `workspace ${quote(name)}`);
}

/** `<keyword> [<scope>] "<key>" { include * autoLayout tb 300 160 [title] }` */
export function viewStatement(
  type: StaticViewType,
  scopeReference: string | undefined,
  key: ViewKey,
  title?: string,
): Written {
  const head = [
    VIEW_KEYWORD[type],
    ...(scopeReference === undefined ? [] : [scopeReference]),
    quote(key),
  ];
  return block(head.join(" "), [
    oneLine("include *"),
    oneLine(`autoLayout ${NEW_VIEW_AUTO_LAYOUT}`),
    ...(title === undefined ? [] : [oneLine(`title ${quote(title)}`)]),
  ]);
}
