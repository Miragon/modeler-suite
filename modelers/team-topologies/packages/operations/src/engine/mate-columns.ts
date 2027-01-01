/**
 * The teams that work with a team at the lanes and with no lane or platform, in a redraw
 * (lane-plan.ts) and in a batch (side-mates.ts): those that work with it are the first column,
 * those that work with one of these the next.
 */
/** a team, and the one that it stands beyond */
export interface Mate {
  readonly id: string;
  readonly by: string;
}

export class MateColumns {
  /** by the team at the lanes, the nearest column first */
  readonly all: ReadonlyMap<string, readonly (readonly Mate[])[]>;
  readonly #ids = new Set<string>();

  /** `at`: the teams at the lanes; `near`: whom a team works with that is no lane, no platform and at none */
  constructor(at: Iterable<string>, near: (team: string) => readonly string[]) {
    const all = new Map<string, Mate[][]>();
    for (const team of at) {
      const columns: Mate[][] = [];
      let next = this.#beyond([team], near);
      while (next.length > 0) {
        columns.push(next);
        next = this.#beyond(
          next.map(({ id }) => id),
          near,
        );
      }
      all.set(team, columns);
    }
    this.all = all;
  }

  #beyond(teams: readonly string[], near: (team: string) => readonly string[]): Mate[] {
    const mates: Mate[] = [];
    for (const by of teams)
      for (const id of near(by)) {
        if (this.#ids.has(id)) continue;
        this.#ids.add(id);
        mates.push({ id, by });
      }
    return mates;
  }

  /** whether a team stands beyond another one */
  has(team: string): boolean {
    return this.#ids.has(team);
  }
}
