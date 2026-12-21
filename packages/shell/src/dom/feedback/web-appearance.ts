import {
  APPEARANCE_STORAGE_KEY,
  documentMode,
  parseAppearanceChoice,
  type AppearanceChoice,
  type Theme,
} from "../../core/index.js";
import { ElementFactory } from "../element.js";
import type { AppearanceHandle, StorageLike, WebAppearanceOptions } from "../types.js";

export interface WebAppearanceContext {
  ownerDocument: Document;
  themes: readonly Theme[];
  /** Required when `themes` includes `"dark"`; read only then. */
  options: WebAppearanceOptions | undefined;
}

export interface WebAppearanceController extends AppearanceHandle {
  /** Stops following `prefers-contrast` and other tabs' `storage` events; leaves `<html>` as it is. */
  destroy(): void;
}

/** On `<html>` for one frame of a mode switch (guide §7); shell-dom.css turns every transition off. */
export const NO_TRANSITION_CLASS = "cd-shell-no-transition";

const CONTRAST_QUERY = "(prefers-contrast: more)";
const SCHEME_MEDIA: Readonly<Record<Theme, string>> = {
  light: "(prefers-color-scheme: light)",
  dark: "(prefers-color-scheme: dark)",
};

/**
 * The web app's appearance choice, kept in storage and on the document.
 */
export class WebAppearance {
  readonly #ownerDocument: Document;
  readonly #themes: readonly Theme[];
  readonly #html: HTMLElement;
  readonly #view: (Window & typeof globalThis) | null;
  readonly #cleanups: (() => void)[] = [];
  #cancelTransitionFrame: (() => void) | undefined;

  private constructor(context: WebAppearanceContext) {
    this.#ownerDocument = context.ownerDocument;
    this.#themes = context.themes;
    this.#html = context.ownerDocument.documentElement;
    this.#view = context.ownerDocument.defaultView;
  }

  /** `change` on a media query list; Safari before 14 only has `addListener`. */
  static #onMediaChange(query: MediaQueryList, listener: () => void): () => void {
    if (typeof query.addEventListener === "function") {
      query.addEventListener("change", listener);
      return () => query.removeEventListener("change", listener);
    }
    query.addListener(listener);
    return () => query.removeListener(listener);
  }

  /**
   * The web host's mode at runtime (guide §13.3), after the head script (`webModeScript`) set it
   * before the first paint. Always: mirrors `(prefers-contrast: more)` as `data-cd-kontrast="hoch"`
   * on `<html>`, at once and on every change. With `"dark"` in `themes` (throws without `options`):
   * `choice()` is the stored choice, read once through `parseAppearanceChoice` (a blocked storage
   * reads `"system"`) and then kept by `setChoice` and other tabs' `storage` events, so a choice the
   * storage refused still holds for the page. `setChoice` writes it (`"system"` removes the key; a
   * throwing storage is ignored) and applies `documentMode` on `<html data-cd-theme>`,
   * `<meta name="color-scheme">` and both `theme-color` metas (created where missing) in one task,
   * with `cd-shell-no-transition` on `<html>` until a nested `requestAnimationFrame`; a `storage`
   * event for the key applies the same way. Light-only: `choice()` is `"system"`, `setChoice` does
   * nothing.
   */
  static connect(context: WebAppearanceContext): WebAppearanceController {
    const { themes, options } = context;
    const darkCapable = themes.includes("dark");
    if (darkCapable && !options) {
      throw new Error(
        '@miragon/modeler-shell: a web modeler whose themes include "dark" needs the appearance option ' +
          "({ themeColors } from its vendored cd-tokens.generated.json)",
      );
    }
    const appearance = new WebAppearance(context);
    appearance.#mirrorContrast();
    const destroy = (): void => {
      for (const cleanup of appearance.#cleanups.splice(0)) cleanup();
    };
    if (!darkCapable || !options) {
      return { choice: () => "system", setChoice() {}, destroy };
    }
    return { ...appearance.#keepChoice(options), destroy };
  }

  #mirrorContrast(): void {
    const view = this.#view;
    const contrast =
      typeof view?.matchMedia === "function" ? view.matchMedia(CONTRAST_QUERY) : undefined;
    if (!contrast) return;
    const mirrorContrast = (): void =>
      ElementFactory.toggleAttribute(this.#html, "data-cd-kontrast", contrast.matches && "hoch");
    mirrorContrast();
    this.#cleanups.push(WebAppearance.#onMediaChange(contrast, mirrorContrast));
  }

  #keepChoice(options: WebAppearanceOptions): AppearanceHandle {
    const view = this.#view;
    const stored = new StoredChoice(options.storage);
    this.#cleanups.push(() => {
      if (this.#cancelTransitionFrame) this.#allowTransitions();
    });
    let current = stored.read();
    const onStorage = (event: StorageEvent): void => {
      // A null key is a clear() of the whole storage: the choice is gone, so "system".
      if (event.key !== null && event.key !== APPEARANCE_STORAGE_KEY) return;
      const next = event.key === null ? "system" : parseAppearanceChoice(event.newValue);
      if (next === current) return;
      current = next;
      this.#apply(next, options);
    };
    if (view) {
      view.addEventListener("storage", onStorage);
      this.#cleanups.push(() => view.removeEventListener("storage", onStorage));
    }
    return {
      choice: () => current,
      setChoice: (choice) => {
        const next = parseAppearanceChoice(choice);
        current = next;
        stored.write(next);
        this.#apply(next, options);
      },
    };
  }

  #nextFrame(callback: () => void): () => void {
    const view = this.#view;
    if (view && typeof view.requestAnimationFrame === "function") {
      const frame = view.requestAnimationFrame(() => callback());
      return () => view.cancelAnimationFrame(frame);
    }
    const timer = setTimeout(callback, 16);
    return () => clearTimeout(timer);
  }

  readonly #allowTransitions = (): void => {
    this.#cancelTransitionFrame?.();
    this.#cancelTransitionFrame = undefined;
    this.#html.classList.remove(NO_TRANSITION_CLASS);
  };

  // The first frame still computes styles with the new colours; only after it may they fade again.
  #suspendTransitions(): void {
    this.#cancelTransitionFrame?.();
    this.#html.classList.add(NO_TRANSITION_CLASS);
    this.#cancelTransitionFrame = this.#nextFrame(() => {
      this.#cancelTransitionFrame = this.#nextFrame(this.#allowTransitions);
    });
  }

  #metaFor(name: string, media?: string): HTMLMetaElement {
    const ownerDocument = this.#ownerDocument;
    const normalize = (value: string | null): string =>
      (value ?? "").replace(/\s+/g, "").toLowerCase();
    const existing = [
      ...ownerDocument.querySelectorAll<HTMLMetaElement>(`meta[name="${name}"]`),
    ].find((meta) =>
      media === undefined ? true : normalize(meta.getAttribute("media")) === normalize(media),
    );
    if (existing) return existing;
    const created = new ElementFactory(ownerDocument).create("meta", { name, media });
    (ownerDocument.head ?? this.#html).append(created);
    return created;
  }

  #apply(choice: AppearanceChoice, options: WebAppearanceOptions): void {
    const mode = documentMode(choice, this.#themes, options.themeColors);
    this.#suspendTransitions();
    this.#html.setAttribute("data-cd-theme", mode.theme);
    this.#metaFor("color-scheme").setAttribute("content", mode.colorScheme);
    this.#metaFor("theme-color", SCHEME_MEDIA.light).setAttribute("content", mode.themeColor.light);
    this.#metaFor("theme-color", SCHEME_MEDIA.dark).setAttribute("content", mode.themeColor.dark);
  }
}

/**
 * The appearance choice as the web app keeps it, in the given storage or `localStorage`.
 */
class StoredChoice {
  constructor(private readonly given: StorageLike | undefined) {}

  read(): AppearanceChoice {
    try {
      return parseAppearanceChoice(this.#storage()?.getItem(APPEARANCE_STORAGE_KEY));
    } catch {
      return "system";
    }
  }

  write(choice: AppearanceChoice): void {
    try {
      const target = this.#storage();
      if (choice === "system") target?.removeItem(APPEARANCE_STORAGE_KEY);
      else target?.setItem(APPEARANCE_STORAGE_KEY, choice);
    } catch {
      // Blocked or full: the choice still applies for this page.
    }
  }

  #storage(): StorageLike | undefined {
    if (this.given) return this.given;
    try {
      return globalThis.localStorage;
    } catch {
      return undefined;
    }
  }
}
