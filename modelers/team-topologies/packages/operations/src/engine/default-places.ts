/**
 * Where a new element goes that no hint places: a first stream-aligned team above
 * the first platform there is, an enabling team left of the stream-aligned teams, a
 * complicated-subsystem team right of them, a platform below them left-aligned with
 * the first column, a flow above everything and over all teams (flow-span.ts), a note
 * right of its target, below one that has lanes there, beside the lanes for what stands
 * between them. The next stream-aligned team goes
 * on with the arrangement (next-stream.ts); lanes, the first ones too, are lane-batch.ts's.
 */
import { cut, type Rect } from "@miragon/modeler-operations";
import { TEAM_TYPE_SPECS } from "@miragon/team-topologies-schema-model";

import {
  COLUMN_GAP,
  NOTE_GAP,
  NOTE_MARGIN,
  ORIGIN,
  SIDE_GAP,
  STACK_GAP,
  TeamArrangement,
} from "./arrangement.js";
import { Box } from "./box.js";
import { ById } from "./by-id.js";
import type { TeamNode } from "./draft.js";
import { FlowSpan } from "./flow-span.js";
import { FIRST_LANE } from "./lane-grid.js";
import type { Scene } from "./scene.js";
import type { Direction } from "./sweep.js";

/** where a sweep to a free slot starts and how it goes on */
export interface Place {
  readonly start: Rect;
  readonly direction: Direction;
  readonly gap: number;
  /** the place in words, a line's and a refusal's */
  readonly where: string;
  /** what the line says of it after that */
  readonly detail?: string;
  /** where the sweep went, in the line's words, when it had to leave the start */
  readonly further: string;
}

export class DefaultPlaces {
  readonly #scene: Scene;

  constructor(scene: Scene) {
    this.#scene = scene;
  }

  /** a team's place by its type, a stream-aligned one's as the first of a topology */
  team(team: TeamNode): Place {
    switch (team.type) {
      case "stream-aligned":
        return this.#firstStream(team);
      case "enabling":
        return this.#enabling(team);
      case "complicated-subsystem":
        return this.#complicatedSubsystem(team);
      case "platform":
        return this.#platform(team);
    }
  }

  /** a flow's place: above everything, over all teams there are */
  flow(id: string): Place {
    const { height, width: own } = this.#scene.box(id);
    const first = this.#streams();
    const { x, width } = FlowSpan.over(this.#scene.teams()) ?? { x: first.x, width: own };
    const top = (Box.around(this.#scene.shapes()) ?? first).y;
    const y = Math.round(top - STACK_GAP - height);
    return {
      start: { x, y, width, height },
      direction: "up",
      gap: STACK_GAP,
      where: "above the teams",
      further: "further up",
    };
  }

  /** a note's place: right of its target, or of everything where it has none that stands somewhere */
  note(id: string, target: string | undefined): Place {
    const sweep = { direction: "down", gap: NOTE_GAP, further: "further down" } as const;
    const { size } = this.#scene.box(id);
    if (target !== undefined && this.#scene.isPlaced(target)) {
      const aside = this.#leftOfLanes(target);
      if (aside !== undefined) {
        const [team, lanes] = aside;
        const { x, bottom } = this.#scene.box(team);
        const left = Math.min(x, lanes.x - NOTE_MARGIN - size.width);
        const start = { x: Math.round(left), y: Math.round(bottom + NOTE_MARGIN), ...size };
        return { ...sweep, start, where: `below ${cut(team)}` };
      }
      const start = this.#scene.box(target).beside(size, "rightOf", NOTE_GAP);
      const margin = this.#besideLanes(target, start);
      return { ...sweep, start, where: `right of ${cut(target)}`, ...margin };
    }
    const all = Box.around(this.#scene.shapes()) ?? new Box({ ...ORIGIN, width: 0, height: 0 });
    const start = { x: Math.round(all.right + NOTE_GAP), y: Math.round(all.y), ...size };
    return { ...sweep, start, where: "right of the teams" };
  }

  /** a free place right or left of the lanes for a note on what stands between two rows of them, which right of that would go below them all */
  #besideLanes(
    target: string,
    { y, width, height }: Rect,
  ): Pick<Place, "start" | "where"> | undefined {
    if (!this.#scene.areLanes || this.#scene.kindOf(target) !== "interaction") return undefined;
    const on = this.#scene.box(target);
    const isOver = (row: Box): boolean => row.x <= on.x && row.right >= on.right;
    const rows = new Map([...this.#rows()].filter(([, row]) => isOver(row)));
    const teams = this.#scene.hits(on, (_, kind) => kind === "team");
    if (teams.length === 0 || !teams.every((id) => rows.has(id))) return undefined;
    const { x, right } = Box.around(teams.map((id) => rows.get(id)!))!;
    const { bottom } = Box.around(rows.values())!;
    for (const [side, at] of [
      ["right", right + NOTE_GAP],
      ["left", x - NOTE_GAP - width],
    ] as const) {
      const start = { x: Math.round(at), y, width, height };
      const slot = this.#scene.freeSlot(start, "down", NOTE_GAP)?.rect;
      if (slot !== undefined && slot.y + height <= bottom)
        return { start: slot, where: `${side} of the lanes` };
    }
    return undefined;
  }

  /** the lanes and the platforms */
  #rows(): ReadonlyMap<string, Box> {
    const rows = this.#scene.teams().filter(({ type }) => TeamArrangement.isRow(type));
    return new Map(rows.map((t) => [t.id, Box.of(t)]));
  }

  /** the team left of lanes or platforms that a note on `target` belongs to, and what it stands beside: right of it the note would have to go below all those */
  #leftOfLanes(target: string): readonly [string, Box] | undefined {
    if (!this.#scene.areLanes) return undefined;
    const rows = [...this.#rows().values()];
    for (const id of this.#scene.hits(this.#scene.box(target), (_, kind) => kind === "team")) {
      const { y, right, bottom } = this.#scene.box(id);
      const beside = Box.around(rows.filter((row) => row.y < bottom && row.bottom > y));
      if (beside !== undefined && right <= beside.x) return [id, beside];
    }
    return undefined;
  }

  #firstStream({ size }: TeamNode): Place {
    const [platform] = [...new ById(this.#scene.teams().filter((t) => t.type === "platform"))].sort(
      (a, b) => a.position.x - b.position.x || a.position.y - b.position.y,
    );
    const corner = platform
      ? {
          x: Math.round(platform.position.x),
          y: Math.round(platform.position.y - STACK_GAP - size.height),
        }
      : ORIGIN;
    return {
      start: { ...corner, ...size },
      direction: "right",
      gap: COLUMN_GAP,
      where: "as the first stream-aligned team",
      ...(platform ? { detail: `, above ${cut(platform.id)}` } : {}),
      further: "further right",
    };
  }

  #enabling({ size }: TeamNode): Place {
    const streams = this.#streams();
    const isLanes = this.#scene.arrangement().orientation === "lanes";
    const y = isLanes ? Math.round(streams.y) : DefaultPlaces.#centredOn(streams, size.height);
    return {
      start: { x: Math.round(streams.x - SIDE_GAP - size.width), y, ...size },
      direction: "left",
      gap: SIDE_GAP,
      where: "left of the stream-aligned teams",
      further: "further left",
    };
  }

  #complicatedSubsystem({ size }: TeamNode): Place {
    const streams = this.#streams();
    const y = DefaultPlaces.#centredOn(streams, size.height);
    return {
      start: { x: Math.round(streams.right + SIDE_GAP), y, ...size },
      direction: "right",
      gap: SIDE_GAP,
      where: "right of the stream-aligned teams",
      further: "further right",
    };
  }

  #platform({ size }: TeamNode): Place {
    const streams = this.#streams();
    return {
      start: { x: Math.round(streams.x), y: Math.round(streams.bottom + STACK_GAP), ...size },
      direction: "down",
      gap: STACK_GAP,
      where: "below the stream-aligned teams",
      further: "further down",
    };
  }

  /** the box around the stream-aligned teams, or where the first one would go when there is none */
  #streams(): Box {
    const streams = this.#scene.teams().filter((t) => t.type === "stream-aligned");
    const first = this.#scene.areLanes
      ? FIRST_LANE
      : { ...ORIGIN, ...TEAM_TYPE_SPECS["stream-aligned"].defaultSize };
    return Box.around(streams.map((t) => Box.of(t))) ?? new Box(first);
  }

  static #centredOn(box: Box, height: number): number {
    return Math.round(box.y + box.height / 2 - height / 2);
  }
}
