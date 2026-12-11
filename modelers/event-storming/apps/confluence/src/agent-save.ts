import type { BoardTextMerge } from "./board-sync.js";
import { VersionConflictError, type StoredBoard } from "./board-store.js";

/** What an agent's save needs of a board's store: the current version, an older one, a write. */
export interface AgentBoardStore {
  read(): Promise<StoredBoard>;
  readVersion(version: number): Promise<StoredBoard>;
  /** Writes the next version after `baseVersion`; throws `VersionConflictError` on a stale base. */
  write(text: string, baseVersion: number): Promise<number>;
}

export type AgentSaveResult =
  | { readonly kind: "saved"; readonly version: number; readonly merged: boolean }
  /** The notation cannot read the text: nothing was saved. */
  | { readonly kind: "invalid"; readonly findings: readonly string[] }
  /** Nothing was saved; the agent starts again from this version and text. */
  | {
      readonly kind: "conflict";
      readonly reason: string;
      readonly version: number;
      readonly text: string;
    };

export interface AgentSaveOptions {
  store: AgentBoardStore;
  merge: BoardTextMerge;
  /** What the notation's parser cannot read in a text; empty when it reads all of it. */
  findings(text: string): readonly string[];
}

/** A write that keeps landing between the read and the write gives up after this many tries. */
const MAX_ATTEMPTS = 3;

/**
 * Saves a board text an agent wrote on top of `baseVersion`. A version written since then is
 * merged in with the notation's merge, as the board does for its user; a text the notation
 * cannot read, or a change the merge refuses, saves nothing and tells the agent why.
 */
export async function saveFromAgent(
  options: AgentSaveOptions,
  agentText: string,
  baseVersion: number,
): Promise<AgentSaveResult> {
  const findings = options.findings(agentText);
  if (findings.length > 0) return { kind: "invalid", findings };
  const { store } = options;
  const base = await store.readVersion(baseVersion).catch(() => undefined);
  for (let attempt = 1; ; attempt++) {
    const current = await store.read();
    if (!base || baseVersion < 1 || baseVersion > current.version) {
      return { kind: "conflict", reason: `The board has no version ${baseVersion}.`, ...current };
    }
    const merged = baseVersion !== current.version;
    let next: string;
    try {
      next = merged ? options.merge(base.text, current.text, agentText) : agentText;
    } catch (error) {
      const reason = `A change made since version ${baseVersion} touches the same elements: ${String(error)}`;
      return { kind: "conflict", reason, ...current };
    }
    try {
      return { kind: "saved", version: await store.write(next, current.version), merged };
    } catch (error) {
      if (!(error instanceof VersionConflictError) || attempt >= MAX_ATTEMPTS) throw error;
    }
  }
}
