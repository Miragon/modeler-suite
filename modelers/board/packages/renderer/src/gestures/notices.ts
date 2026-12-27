// ── notices: what the board tells the person about a file it took or refused ──

interface Notice {
  id: number;
  kind: "refused" | "added";
  text: string;
}

/** a refusal stays long enough to be read, and can be closed; a confirmation goes sooner */
const NOTICE_MS = { refused: 15_000, added: 6_000 } as const;

/**
 * What the board tells the person about a file it took or refused.
 */
class BoardNotices {
  #list: readonly Notice[] = [];
  #next = 1;
  readonly #listeners = new Set<() => void>();

  // the hooks of React take these two unbound: `useSyncExternalStore(notices.subscribe, notices.getSnapshot)`
  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  };

  readonly getSnapshot = (): readonly Notice[] => this.#list;

  push(kind: Notice["kind"], text: string): void {
    const id = this.#next++;
    // the last three: a folder of files dropped at once must not bury the board
    this.#set([...this.#list, { id, kind, text }].slice(-3));
    setTimeout(() => this.dismiss(id), NOTICE_MS[kind]);
  }

  dismiss(id: number): void {
    this.#set(this.#list.filter((notice) => notice.id !== id));
  }

  #set(to: readonly Notice[]): void {
    this.#list = to;
    for (const listener of [...this.#listeners]) listener();
  }
}

/** one board per page: the toolbar shows them */
export const notices = new BoardNotices();
