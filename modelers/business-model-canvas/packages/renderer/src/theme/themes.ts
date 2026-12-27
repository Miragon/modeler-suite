import type { AppearanceTheme } from "@miragon/modeler-api";
import { businessModelCanvasNotation } from "@miragon/business-model-canvas-dsl/notation";

/**
 * The themes the diagram draws, the fallback first (guide §13.5): the notation descriptor's. Light
 * only until every Miragon modeler moves to dark at once.
 */
export const THEMES: readonly AppearanceTheme[] = businessModelCanvasNotation.themes;
