import { wardleyNotation } from "@miragon/wardley-dsl/notation";

/**
 * The themes a Wardley map can be drawn in (`appearance.themes` of `@miragon/modeler-api`): the
 * notation's own list, so the contract, the chrome of both apps and the VS Code theme bridge cannot
 * disagree. The module touches no DOM, for hosts that read it outside the browser
 * (`@miragon/wardley-renderer/themes`).
 */
export const WARDLEY_THEMES = wardleyNotation.themes;
