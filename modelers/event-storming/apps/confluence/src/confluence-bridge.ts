/** Where a board macro sits: its page and its own id on that page. */
export interface MacroLocation {
  readonly pageId: string;
  readonly macroId: string;
}

/**
 * What the board needs of Confluence. In a Forge app it is `@forge/bridge`; in the local harness a
 * fake that sends the same REST calls to a server mimicking Confluence.
 */
export interface ConfluenceBridge {
  /** A call to Confluence's REST API as the current user. */
  requestConfluence(path: string, init?: RequestInit): Promise<Response>;
  showFlag(severity: "info" | "error", message: string): void;
}
