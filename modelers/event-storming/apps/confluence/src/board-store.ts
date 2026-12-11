/** A board as Confluence keeps it; version 0 means there is none yet. */
export interface StoredBoard {
  readonly text: string;
  readonly version: number;
}

/**
 * Where Confluence keeps a board: the `.storm` attachment of a page (the macro) or the body of a
 * custom content of its own (the board as content, like a whiteboard).
 */
export interface BoardStore {
  currentVersion(): Promise<number>;
  read(): Promise<StoredBoard>;
  /**
   * Writes `text` as the next version after `baseVersion`. A store that can refuse a write on a
   * stale base throws `VersionConflictError`; one that cannot writes anyway and reports the version
   * its write landed on as `overwritten`.
   */
  write(text: string, baseVersion: number): Promise<WrittenBoard>;
}

/** The version a write got, and the one written in between that it landed on, if any. */
export interface WrittenBoard {
  readonly version: number;
  readonly overwritten?: StoredBoard | undefined;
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
