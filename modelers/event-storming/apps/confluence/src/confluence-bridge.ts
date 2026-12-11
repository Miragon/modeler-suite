/**
 * What the board needs of Confluence. In a Forge app it is `@forge/bridge`; in the local harness a
 * fake that sends the same REST calls to a server mimicking Confluence.
 */
export interface ConfluenceBridge {
  /** A call to Confluence's REST API as the current user. */
  requestConfluence(path: string, init?: RequestInit): Promise<Response>;
  showFlag(severity: "info" | "error", message: string, action?: FlagAction): void;
}

/** A button on a flag, as Atlassian's flags offer it. */
export interface FlagAction {
  readonly text: string;
  onClick(): void;
}
