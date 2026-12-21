import { eventStormingNotation } from "@miragon/event-storming-dsl/notation";

/**
 * The modes Event Storming draws, the one it falls back to first: the notation's own list, so the
 * contract's `appearance.themes`, the chrome of both apps and the VS Code theme bridge cannot
 * disagree.
 */
export const EVENT_STORMING_THEMES = eventStormingNotation.themes;
