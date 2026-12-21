import type { Page } from "playwright-core";
import type { LabelEditorHooks } from "../harness.js";
import type { PagePoint } from "./shell-page.js";

export interface LabelEditorOptions {
  /**
   * The elements a double-click opens the editor on, as a CSS selector; the first one whose centre
   * a pointer reaches is taken. Default: every diagram-js shape.
   */
  readonly elements?: string | undefined;
  /** The label editor, which takes the focus once open, as a CSS selector. */
  readonly editor: string;
  /** The text the nth opening types: one no label holds yet. Default `Edited<n>`. */
  readonly draft?: ((opening: number) => string) | undefined;
}

/**
 * The kit's `labelEditor` hooks, the way a user edits a label: a double-click on an element opens
 * its editor, and the typed text stays uncommitted. Every opening types another text, so a commit
 * after a commit still changes the document.
 */
export class LabelEditor implements LabelEditorHooks<Page> {
  readonly #elements: string;
  readonly #editor: string;
  readonly #draft: (opening: number) => string;
  #openings = 0;

  constructor({ elements, editor, draft }: LabelEditorOptions) {
    this.#elements = elements ?? ".djs-container .djs-shape[data-element-id]";
    this.#editor = editor;
    // No space at the end: a contenteditable holds a trailing one as U+00A0 for a moment.
    this.#draft = draft ?? ((opening) => `Edited${opening}`);
  }

  async open(page: Page): Promise<string> {
    const centre = await page.evaluate(LabelEditor.reachableCentre, this.#elements);
    if (!centre) throw new Error(`no element "${this.#elements}" a pointer reaches`);
    await page.mouse.dblclick(centre.x, centre.y);
    await page.waitForFunction(
      (editor) => document.activeElement?.matches(editor) === true,
      this.#editor,
    );
    this.#openings += 1;
    const typed = this.#draft(this.#openings);
    await page.keyboard.type(typed);
    await page.waitForFunction(
      ({ editor, typed }) => {
        const field = document.activeElement;
        if (!field?.matches(editor)) return false;
        const text =
          field instanceof HTMLTextAreaElement || field instanceof HTMLInputElement
            ? field.value
            : (field.textContent ?? "");
        return text.includes(typed);
      },
      { editor: this.#editor, typed },
    );
    return typed;
  }

  /** The centre of the first element a pointer reaches there, no chrome or other element above it. */
  private static reachableCentre(elements: string): PagePoint | null {
    for (const element of document.querySelectorAll(elements)) {
      const box = element.getBoundingClientRect();
      const x = box.left + box.width / 2;
      const y = box.top + box.height / 2;
      if (document.elementFromPoint(x, y)?.closest("[data-element-id]") === element)
        return { x, y };
    }
    return null;
  }
}
