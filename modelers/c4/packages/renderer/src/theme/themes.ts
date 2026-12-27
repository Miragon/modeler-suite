import type { AppearanceTheme } from "@miragon/modeler-api";
import { c4Notation } from "@miragon/c4-dsl/notation";

/**
 * The themes the diagram can be drawn in, the one to fall back to first (guide §13.5): the
 * notation's own list, so the contract's `appearance.themes`, the shell's `themes` in both apps and
 * the theme bridge of the extension host cannot disagree. A module of its own without the diagram,
 * for Node code that still reads it as `@miragon/c4-renderer/themes`.
 */
export const THEMES: readonly AppearanceTheme[] = c4Notation.themes;
