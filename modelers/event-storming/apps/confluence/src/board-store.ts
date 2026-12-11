/** A board as Confluence keeps it; version 0 means there is none yet. */
export interface StoredBoard {
  readonly text: string;
  readonly version: number;
}

/** Where Confluence keeps a board: the `.storm` text in the body of a custom content. */
export interface BoardStore {
  currentVersion(): Promise<number>;
  /** Whether the current user may change the board; a reader gets a locked canvas. */
  canEdit(): Promise<boolean>;
  read(): Promise<StoredBoard>;
  /**
   * Writes `text` as the next version after `baseVersion` and returns its number; throws
   * `VersionConflictError` when Confluence already has a newer version than the base.
   */
  write(text: string, baseVersion: number): Promise<number>;
}

/** Confluence refused a write because a newer version than its base exists. */
export class VersionConflictError extends Error {
  constructor(readonly baseVersion: number) {
    super(`A newer version than ${baseVersion} exists`);
  }
}

export class ConfluenceRequestError extends Error {
  constructor(
    readonly status: number,
    action: string,
    body: string,
  ) {
    super(`Confluence refused to ${action} (HTTP ${status}): ${body.slice(0, 300)}`);
  }
}

export async function expectOk(response: Response, action: string): Promise<Response> {
  if (!response.ok) {
    throw new ConfluenceRequestError(response.status, action, await response.text());
  }
  return response;
}
