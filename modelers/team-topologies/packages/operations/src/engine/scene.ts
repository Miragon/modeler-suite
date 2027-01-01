/**
 * Where every element stands while the placement pass runs, and what is free
 * beside them. The boxes at the start sit in an index; an element that moves, or
 * gets a place, is kept apart, so a query looks at the index and at the few that
 * moved. The pass changes no element before `write`: a fork shares the elements
 * and the index and keeps boxes of its own, so a request is tried without copying
 * the topology.
 */
import {
  type Arrangement,
  partiesAmong,
  surrounds,
} from "@miragon/team-topologies-schema-model/interactions";
import type { Rect, Size } from "@miragon/modeler-operations";

import { type Began, TeamArrangement } from "./arrangement.js";
import { Box } from "./box.js";
import { BoxIndex } from "./box-index.js";
import type { InteractionShape, TeamNode, TextAnnotation, TtDocument } from "./draft.js";
import { DocumentElements, type ElementKind, type TopologyElement } from "./elements.js";
import type { Pair } from "./ends.js";
import { type Seat, Seats } from "./seat.js";
import { type Direction, type FreeSlot, Sweep } from "./sweep.js";

/** what a pass started with, which its forks share */
interface Start {
  readonly elements: ReadonlyMap<string, TopologyElement>;
  /** the boxes of what had a place then */
  readonly index: BoxIndex<string>;
  /** what the batch found the stream-aligned teams as (`TeamArrangement.of`) */
  readonly began: Began | undefined;
  /** what is in nobody's way until the pass gives it another box */
  readonly leaving: ReadonlySet<string>;
}

export class Scene {
  readonly #start: Start;
  /** the boxes the pass gave */
  readonly #given: Map<string, Box>;
  /** each box the pass gave, also where the element got another since */
  readonly #gave = new BoxIndex<string>();
  readonly #unplaced: Set<string>;

  private constructor(start: Start, given: Map<string, Box>, unplaced: Set<string>) {
    this.#start = start;
    this.#given = given;
    this.#unplaced = unplaced;
    for (const [id, box] of given) this.#gave.add(box, id);
  }

  /** the scene of `doc`, where the elements of `fresh` have no place yet; `began`: `TeamArrangement.of`'s; `leaving`: what is in nobody's way until it has another one */
  static of(
    doc: TtDocument,
    fresh: ReadonlySet<string>,
    began?: Began,
    leaving: ReadonlySet<string> = new Set(),
  ): Scene {
    const elements = new DocumentElements(doc).byId();
    const unplaced = new Set([...fresh].filter((id) => elements.has(id)));
    const index = new BoxIndex<string>();
    for (const [id, { shape }] of elements) if (!unplaced.has(id)) index.add(Box.of(shape), id);
    return new Scene({ elements, index, began, leaving }, new Map(), unplaced);
  }

  /** a scene to try requests in */
  fork(): Scene {
    return new Scene(this.#start, new Map(this.#given), new Set(this.#unplaced));
  }

  get #elements(): ReadonlyMap<string, TopologyElement> {
    return this.#start.elements;
  }

  // ── the elements ──

  has(id: string): boolean {
    return this.#elements.has(id);
  }

  kindOf(id: string): ElementKind | undefined {
    return this.#elements.get(id)?.kind;
  }

  /** a team where it stands */
  team(id: string): TeamNode | undefined {
    const found = this.#elements.get(id);
    return found?.kind === "team" ? this.#standing(found.shape) : undefined;
  }

  interaction(id: string): InteractionShape | undefined {
    const found = this.#elements.get(id);
    return found?.kind === "interaction" ? this.#standing(found.shape) : undefined;
  }

  annotation(id: string): TextAnnotation | undefined {
    const found = this.#elements.get(id);
    return found?.kind === "annotation" ? found.shape : undefined;
  }

  /** the placed teams where they stand, in the file's order */
  teams(): TeamNode[] {
    const teams: TeamNode[] = [];
    for (const [id, { kind, shape }] of this.#elements)
      if (kind === "team" && !this.#unplaced.has(id)) teams.push(this.#standing(shape));
    return teams;
  }

  /** whether the batch found the stream-aligned teams as lanes */
  get areLanes(): boolean {
    return this.#start.began === "lanes";
  }

  /** how the stream-aligned teams are arranged where they stand */
  arrangement(): TeamArrangement {
    return TeamArrangement.of(this.teams(), this.#start.began);
  }

  /** the arrangement a neighbour hint puts the teams of `moving` along */
  arrangementAlong(moving: ReadonlySet<string>): TeamArrangement {
    return TeamArrangement.along(this.teams(), moving, this.#start.began);
  }

  /** the boxes of the placed elements that are no interaction, or of those of one kind */
  shapes(only?: ElementKind): Box[] {
    const boxes: Box[] = [];
    for (const [id, { kind }] of this.#elements)
      if ((only ? kind === only : kind !== "interaction") && !this.#unplaced.has(id))
        boxes.push(this.box(id));
    return boxes;
  }

  #standing<T extends TopologyElement["shape"]>(shape: T): T {
    const box = this.#given.get(shape.id);
    return box === undefined ? shape : { ...shape, position: box.position, size: box.size };
  }

  // ── their places ──

  isPlaced(id: string): boolean {
    return this.#elements.has(id) && !this.#unplaced.has(id);
  }

  /** whether the batch added the element and the pass gave it no place yet */
  isUnplaced(id: string): boolean {
    return this.#unplaced.has(id);
  }

  /** what has no place yet, by id */
  get unplaced(): readonly string[] {
    return [...this.#unplaced].sort();
  }

  box(id: string): Box {
    return this.#given.get(id) ?? Box.of(this.#elements.get(id)!.shape);
  }

  /** the boxes the pass gave, by the element's id */
  get given(): ReadonlyMap<string, Box> {
    return this.#given;
  }

  /** gives an element a box: a place, a move, a platform's new width */
  put(id: string, rect: Rect): void {
    const box = new Box(rect);
    this.#given.set(id, box);
    this.#gave.add(box, id);
    this.#unplaced.delete(id);
  }

  /** writes every box the pass gave into its element */
  write(): void {
    for (const [id, box] of this.#given) {
      const { shape } = this.#elements.get(id)!;
      shape.position = box.position;
      shape.size = box.size;
    }
  }

  // ── what lies where ──

  /** the placed elements whose box overlaps `rect` and that `accept` takes, by id */
  hits(rect: Rect, accept: (id: string, kind: ElementKind) => boolean = () => true): string[] {
    const hits = new Set<string>();
    for (const { value: id } of this.#start.index.all(rect)) {
      if (this.#isInItsPlace(id) && accept(id, this.#elements.get(id)!.kind)) hits.add(id);
    }
    for (const { rect: box, value: id } of this.#gave.all(rect)) {
      if (this.#given.get(id) === box && accept(id, this.#elements.get(id)!.kind)) hits.add(id);
    }
    return [...hits].sort();
  }

  /** whether an element stands where it stood at the start */
  #isInItsPlace(id: string): boolean {
    return !this.#given.has(id) && !this.#start.leaving.has(id);
  }

  /** `start`, or the first slot after it toward `direction` that nothing placed covers (sweep.ts) */
  freeSlot(start: Rect, direction: Direction, gap: number): FreeSlot | undefined {
    return new Sweep((slot) => this.hits(slot).map((id) => this.box(id))).from(
      start,
      direction,
      gap,
    );
  }

  /**
   * The seat of an interaction of `size` on two teams, in reading order, as they
   * stand (seat.ts), the way `arrangement` says where it is given. A third team in
   * the way is named by id, where repair names it by the file's order.
   */
  seatOn([first, second]: Pair, size: Size, arrangement?: Arrangement): Seat {
    const seats = new Seats((rect) => {
      const teams = this.hits(rect, (_, kind) => kind === "team").map((id) => ({
        id,
        box: this.box(id),
      }));
      return partiesAmong(teams).map((team) => team.id);
    });
    return seats.on(
      { id: first, box: this.box(first) },
      { id: second, box: this.box(second) },
      size,
      arrangement,
    );
  }

  /** whether an interaction of `size` has a seat between two teams as they stand, whichever comes first */
  areFacing([a, b]: Pair, size: Size): boolean {
    return this.seatOn([a, b], size).ok || this.seatOn([b, a], size).ok;
  }

  /** the placed teams drawn around a team, by id */
  around(id: string): string[] {
    return this.#nested(id, surrounds);
  }

  /** the placed teams inside a team, by id */
  inside(id: string): string[] {
    return this.#nested(id, (other, box) => surrounds(box, other));
  }

  /** whether a team would leave one drawn around it for a place at `other` */
  leavesOuter(id: string, other: string): boolean {
    const around = this.around(other);
    return this.around(id).some((outer) => !around.includes(outer));
  }

  #nested(id: string, isNested: (other: Rect, box: Rect) => boolean): string[] {
    const isLeaving = this.#start.leaving.has(id);
    if (!this.isPlaced(id) || isLeaving || this.kindOf(id) !== "team") return [];
    const box = this.box(id);
    return this.hits(
      box,
      (other, kind) => kind === "team" && other !== id && isNested(this.box(other), box),
    );
  }
}
