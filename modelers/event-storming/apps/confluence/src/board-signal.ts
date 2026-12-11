/**
 * A board's open copies tell each other about a new version, so a change shows in seconds instead
 * of at the next poll. Only the version number travels; the text is read through the store, under
 * Confluence's permissions. In Forge it is Forge Realtime, in the harness a `BroadcastChannel`.
 */
export interface BoardSignal {
  announce(version: number): void;
  /** Calls `onVersion` for each version another copy announces; returns the unsubscribe. */
  listen(onVersion: (version: number) => void): () => void;
}
