import type { Locator, Page } from "playwright-core";

/** Where a key pressed in a code editor ended: at `window` as it was, taken by a listener, or never. */
export type KeyReach = "free" | "prevented" | "stopped";

const MODIFIERS = ["Alt", "Control", "Meta", "Shift"];

/**
 * A focusable stand-in for a code editor a page embeds next to the modeler: an element that edits
 * through an `EditContext` (where the browser has one, Chromium) or an element inside a Monaco
 * editor. Neither is an input or contenteditable; both are text fields (guide §5.8), so the
 * modeler's keys leave them alone.
 */
export class CodeEditor {
  readonly #field: Locator;

  private constructor(field: Locator) {
    this.#field = field;
  }

  /** Adds one stand-in of each kind the browser can have to the page. */
  static async addTo(page: Page): Promise<CodeEditor[]> {
    const ids = await page.evaluate(() => {
      const EditContext = (window as { EditContext?: new () => object }).EditContext;
      const editors: HTMLElement[] = [];
      if (EditContext) {
        const editor = document.body.appendChild(document.createElement("div"));
        editors.push(Object.assign(editor, { editContext: new EditContext() }));
      }
      const monaco = document.body.appendChild(document.createElement("div"));
      monaco.className = "monaco-editor";
      editors.push(monaco.appendChild(document.createElement("div")));
      return editors.map((editor, index) => {
        editor.id = `code-editor-${index}`;
        editor.tabIndex = -1;
        return editor.id;
      });
    });
    return ids.map((id) => new CodeEditor(page.locator(`#${id}`)));
  }

  /** Presses `key` in the editor and tells where its keydown ended. */
  async press(key: string): Promise<KeyReach> {
    await this.#field.focus();
    await this.#field.evaluate((element, modifiers) => {
      element.dataset.keydown = "stopped";
      if (element.dataset.recorded) return;
      element.dataset.recorded = "true";
      window.addEventListener("keydown", (event) => {
        if (event.target !== element || modifiers.includes(event.key)) return;
        element.dataset.keydown = event.defaultPrevented ? "prevented" : "free";
      });
    }, MODIFIERS);
    await this.#field.page().keyboard.press(key);
    return (await this.#field.getAttribute("data-keydown")) as KeyReach;
  }
}
