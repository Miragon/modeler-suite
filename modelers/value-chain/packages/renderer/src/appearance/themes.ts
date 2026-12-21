import type { AppearanceTheme } from "@miragon/modeler-api";
import { valueChainNotation } from "@miragon/value-chain-schema-model/notation";

/** The themes the canvas draws (contract 1.5 `appearance.themes`): light, until all go dark. */
export const VALUE_CHAIN_THEMES: readonly AppearanceTheme[] = valueChainNotation.themes;
