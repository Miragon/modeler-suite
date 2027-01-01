/**
 * The teams of a batch that work with a team at the lanes and with none of these themselves
 * (mate-columns.ts): they go along with it. Where it comes to the lanes, goes to their other side
 * or leaves no room for that, they get their places beyond it.
 */
import { cut, SIDE_WORDS } from "@miragon/modeler-operations";
import { INTERACTION_MODE_SPECS, type TeamNode } from "@miragon/team-topologies-schema-model";

import { LANE_GAP, SIDE_GAP, TeamArrangement } from "./arrangement.js";
import { Box } from "./box.js";
import type { LaneAsks } from "./lane-asks.js";
import { LaneGrid, type LaneSide } from "./lane-grid.js";
import type { LaneGroups } from "./lane-groups.js";
import type { LaneLog } from "./lane-log.js";
import { ListsByKey } from "./lists-by-key.js";
import { type Mate, MateColumns } from "./mate-columns.js";
import type { Scene } from "./scene.js";
import { SceneSlots } from "./scene-slots.js";
import type { Ties } from "./ties.js";

/** how high the interaction of two teams side by side is at most */
const SEAT_HEIGHT = INTERACTION_MODE_SPECS.facilitating.defaultSize.height;

/** of the lanes that a batch found (found-lanes.ts) */
interface Found {
  readonly asks: LaneAsks;
  readonly scene: Scene;
  readonly log: LaneLog;
  readonly stood: readonly TeamNode[];
  readonly groups: LaneGroups;
  readonly ties: Ties;
  readonly idle: ReadonlySet<string>;
}

export class SideMates {
  readonly #found: Found;
  /** what the ops left, and what they leave */
  readonly #standing: MateColumns;
  readonly #columns: MateColumns;
  /** the lanes and platforms that the connects name for each team */
  readonly #asked = new ListsByKey<string>();
  readonly #was: ReadonlyMap<string, Box>;

  constructor(found: Found) {
    this.#found = found;
    const { asks, scene, ties, stood, groups } = found;
    this.#was = new Map(stood.map((team) => [team.id, Box.of(team)]));
    for (const { team, row } of [...asks.under, ...asks.beside, ...asks.over])
      this.#asked.add(team, row);
    const near = new ListsByKey<string>();
    for (const {
      ends: [a, b],
    } of asks.mates) {
      near.add(a, b);
      near.add(b, a);
    }
    // the ops may have removed a lane that a platform's triangle was on; and one drawn into a lane stays there
    const isOther = (id: string): boolean =>
      asks.typeOf(id) !== undefined &&
      !this.#isRow(id) &&
      scene.around(id).every((outer) => groups.has(outer));
    const isOn = (id: string): boolean => this.#rows(id).length > 0;
    const isAt = (id: string): boolean => isOn(id) || this.#asked.of(id).length > 0;
    const teams = [...scene.teams().map(({ id }) => id), ...asks.others.keys()].filter(
      (id) => !this.#isRow(id),
    );
    // a new team may have the id of a lane that a platform's triangle was on
    this.#standing = new MateColumns(teams.filter(isOn), (id) =>
      ties.all(id).filter((other) => !asks.isNew(other)),
    );
    this.#columns = new MateColumns(teams.filter(isAt), (id) =>
      [...ties.all(id), ...near.of(id)].filter((other) => isOther(other) && !isAt(other)),
    );
  }

  #isRow(id: string): boolean {
    return TeamArrangement.isRow(this.#found.asks.typeOf(id));
  }

  /** the lanes and platforms that a team works with by what the ops left */
  #rows(team: string): string[] {
    const { asks, ties } = this.#found;
    return asks.isNew(team) ? [] : ties.all(team).filter((id) => this.#isRow(id));
  }

  /** whether a team works with a lane or a platform already, or with a team that does */
  isSeated(team: string): boolean {
    return this.#standing.has(team);
  }

  /** those that go along with a team, which is not in their way */
  of(team: string): string[] {
    return (this.#columns.all.get(team) ?? []).flat().map(({ id }) => id);
  }

  /** once the teams at the lanes have their places */
  draw(): void {
    const { scene, idle } = this.#found;
    const isMoved = (id: string): boolean => this.#was.get(id)?.is(scene.box(id)) !== true;
    const teams = [...this.#columns.all.keys()].filter(
      // the check of the connects says which team has no place
      (id) => scene.isPlaced(id) && (isMoved(id) || this.#hasNew(id)),
    );
    const leaving = [...teams.flatMap((id) => this.of(id)), ...idle];
    const slots = new SceneSlots(scene, leaving, (id) => this.#was.get(id));
    for (const team of teams) {
      const boxes = this.#along(team, slots);
      if (boxes === undefined) this.#place(team, slots);
      else for (const [id, box] of boxes) slots.place(id, box);
    }
  }

  /** whether one of those that go along with a team is still to come to it */
  #hasNew(team: string): boolean {
    return this.of(team).some((id) => !this.#isThere(id));
  }

  /** whether a team stands where all that it works with find it: one that a connect names may stand elsewhere */
  #isThere(team: string): boolean {
    const { asks, scene } = this.#found;
    return (
      this.isSeated(team) ||
      asks.mates.every(
        ({ id, ends }) =>
          !ends.includes(team) || scene.areFacing(ends, scene.interaction(id)!.size),
      )
    );
  }

  #isHinted(team: string): boolean {
    return this.#found.asks.others.get(team)?.hint !== undefined;
  }

  #sideOf(team: Box, rows: readonly Box[]): LaneSide {
    return rows.some((row) => team.right <= row.x) ? "left" : "right";
  }

  #side(team: string): LaneSide {
    const { scene } = this.#found;
    const rows = [...this.#rows(team), ...this.#asked.of(team)];
    return this.#sideOf(
      scene.box(team),
      rows.map((row) => scene.box(row)),
    );
  }

  #keepsSide(team: string): boolean {
    const rows = this.#rows(team).map((row) => this.#was.get(row)!);
    return rows.length > 0 && this.#sideOf(this.#was.get(team)!, rows) === this.#side(team);
  }

  /** those that go as far as a team and its middle do, where all of them can */
  #along(team: string, slots: SceneSlots): ReadonlyMap<string, Box> | undefined {
    if (this.#hasNew(team) || !this.#keepsSide(team)) return undefined;
    const { scene } = this.#found;
    const [was, box] = [this.#was.get(team)!, scene.box(team)];
    const dx = box.x - was.x;
    const dy = box.y + box.height / 2 - was.y - was.height / 2;
    // the lanes may have taken them along already
    const mates = this.of(team).flatMap((id) => {
      const stood = this.#was.get(id);
      return stood === undefined ? [] : [[id, stood.movedBy({ dx, dy })] as const];
    });
    const boxes = new Map(mates);
    const isFree = [...boxes].every(([id, to]) => slots.inTheWay(id, to).length === 0);
    return isFree ? boxes : undefined;
  }

  #place(team: string, slots: SceneSlots): void {
    const { asks, scene, log } = this.#found;
    const side = this.#side(team);
    let last = scene.box(team);
    for (const column of this.#columns.all.get(team)!) {
      const mates = column.filter(({ id }) => !this.#isHinted(id));
      last = this.#drawColumn(mates, last, side, slots);
      for (const { id, by } of mates) {
        const verb = asks.isNew(id) ? "placed" : "moved";
        const where = SIDE_WORDS[side === "left" ? "leftOf" : "rightOf"];
        log.did(id, `${verb} ${cut(id)} ${where} ${cut(by)}`);
      }
    }
  }

  /** draws those of a column one below the other, beyond the one before it, so far apart that two have their seats on a low team; the box around them */
  #drawColumn(mates: readonly Mate[], last: Box, side: LaneSide, slots: SceneSlots): Box {
    const sizes = mates.map(({ id }) => {
      const { type, size } = this.#found.scene.team(id)!;
      return { ...size, height: LaneGrid.ownHeight(type, size.height) };
    });
    const gap = Math.max(LANE_GAP, 2 * SEAT_HEIGHT - last.height);
    const height = sizes.reduce((sum, size) => sum + size.height + gap, -gap);
    let y = Math.round(last.y + last.height / 2 - height / 2);
    const boxes = mates.map(({ id }, i) => {
      const { x } = LaneGrid.beside([last], side, sizes[i]!);
      const box = slots.free(id, { ...sizes[i]!, x, y }, side, SIDE_GAP);
      slots.place(id, box);
      y += box.height + gap;
      return box;
    });
    return Box.around(boxes) ?? last;
  }
}
