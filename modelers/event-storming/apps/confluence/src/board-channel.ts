/**
 * The Forge Realtime channel of one board. It is a global channel: the board's own view, the
 * macros that embed it and the app's MCP tools have no Confluence context in common. Only version
 * numbers travel on it; whoever hears one reads the text through REST under their own permissions.
 */
export const boardChannel = (boardId: string): string => `event-storming-board-${boardId}`;
