import type { AppearanceTheme } from "@miragon/modeler-api";
import { contextMapsNotation } from "@miragon/context-maps-schema-model/notation";

/**
 * The modes the map can be drawn in, the fallback first: the contract's `appearance.themes`, the
 * notation descriptor's `themes`.
 */
export const CONTEXT_MAPS_THEMES: readonly AppearanceTheme[] = contextMapsNotation.themes;
