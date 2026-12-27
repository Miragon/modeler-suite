import type { AppearanceTheme } from '@miragon/modeler-api';

/**
 * The themes the canvas draws in, the one to fall back to first (guide §13.5): light only until the
 * joint dark-mode release moves every Miragon modeler to `['light', 'dark']` at once. A module
 * without imports, so the web app's Vite config reads it from source before anything is built.
 */
export const THEMES: readonly AppearanceTheme[] = Object.freeze(['light'] as const);
