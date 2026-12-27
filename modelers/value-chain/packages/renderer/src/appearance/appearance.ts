import type { AppearanceSurface, AppearanceTheme } from "@miragon/modeler-api";
import { VALUE_CHAIN_THEMES } from "./themes.js";

const THEME_ATTRIBUTE = "data-cd-theme";
const CONTRAST_ATTRIBUTE = "data-cd-kontrast";
const HIGH_CONTRAST = "hoch";

/**
 * The appearance a host asks one mount for: `set` writes the mode on `root`, so the tokens resolve
 * there, not in the host's page (guide §13.3); exports stay light.
 */
export class Appearance {
  readonly #root: HTMLElement;
  readonly #isDestroyed: () => boolean;

  constructor(root: HTMLElement, isDestroyed: () => boolean) {
    this.#root = root;
    this.#isDestroyed = isDestroyed;
  }

  /** The contract's `appearance`: a plain object, so a host may call its `set` on its own. */
  surface(): AppearanceSurface {
    return {
      themes: VALUE_CHAIN_THEMES,
      set: (request) => this.#set(request),
    };
  }

  #set(request: unknown): void {
    if (this.#isDestroyed()) return;
    this.#root.setAttribute(
      THEME_ATTRIBUTE,
      Appearance.#drawnTheme(Appearance.#requested(request, "theme")),
    );
    if (Appearance.#requested(request, "contrast") === "high") {
      this.#root.setAttribute(CONTRAST_ATTRIBUTE, HIGH_CONTRAST);
    } else {
      this.#root.removeAttribute(CONTRAST_ATTRIBUTE);
    }
  }

  static #drawnTheme(theme: unknown): AppearanceTheme {
    return (
      VALUE_CHAIN_THEMES.find((listed) => listed === theme) ?? VALUE_CHAIN_THEMES[0] ?? "light"
    );
  }

  /** A field of a request from a host that TypeScript does not check: any value, never a throw. */
  static #requested(request: unknown, field: "theme" | "contrast"): unknown {
    if (typeof request !== "object" || request === null) return undefined;
    try {
      return (request as Record<string, unknown>)[field];
    } catch {
      return undefined;
    }
  }
}
