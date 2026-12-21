import { diagramNotation } from '@miragon/__NOTATION__-dsl/notation';

/**
 * The themes the diagram can be drawn in, the one to fall back to first: the notation's own list,
 * so the contract's `appearance.themes`, the chrome of both apps and the theme bridge of the
 * extension host cannot disagree. Light only until the joint dark-mode release moves every
 * Miragon modeler to `['light', 'dark']` at once.
 */
export const THEMES = diagramNotation.themes;
