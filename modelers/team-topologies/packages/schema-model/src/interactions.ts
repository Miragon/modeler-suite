/**
 * The ends of a Team Topology's interactions, read from where they sit: the one rule for it.
 * `Topology.partiesOf` and the outline read by it, and the tt-format skill's checker holds a copy.
 *
 * A `.tt` file names no ends for an interaction: per the Team Topologies notation it is a shape
 * placed on the boundary between the teams it relates (`InteractionShape`: position and size, no
 * source or target). So the ends come from the canvas geometry:
 *
 *  - **seated**: its box overlaps exactly two teams, as every interaction the modeler places does. A
 *    team drawn around another one it overlaps is no party to it: a platform drawn around the teams
 *    that make it up (a platform grouping) lies under every interaction between two of them, which
 *    connects those two;
 *  - **corridor**: it overlaps no team and lies in the gap between two teams that face each other
 *    across it: the nearest team on each side within the interaction's OWN extent. The interaction's
 *    extent, not the two teams', because two teams whose extents only touch can still hold an
 *    interaction between them (`int-payments-cx` in the tests' acme-commerce.corridor.tt). When it
 *    lies in a gap on both axes, the narrower gap holds it, the one whose facing edges are closer: in
 *    the standard layout an interaction dropped between the stream-aligned row and the platform also
 *    has the enabling team on its left and a complicated-subsystem team on its right, far apart;
 *  - **unresolved**: anything else (one team, three or more, no gap, or two gaps of the same width).
 *
 * `between` names the two teams in reading order, the upper one first when they are stacked, the left
 * one first when they sit side by side. The renderer draws the x-as-a-service glyph apex up and stores
 * no rotation, so the provider of an x-as-a-service on a stacked pair is the lower team; one between
 * teams side by side names no provider.
 *
 * A platform under a stack of stream-aligned teams, drawn as lanes, serves every lane of the stack
 * through the one triangle in the lowest: `lanesStackedAbove` names the others. It is a function of its
 * own because an interaction's ends hang on its own place alone, and which lanes it reaches beyond them
 * on every other interaction too: a lane with a triangle of its own is not named twice.
 *
 * Pure and lenient: it takes any JSON value, and a team or interaction without a string id or finite,
 * non-negative geometry is no box. A search looks at the teams near an interaction alone
 * (`canvas-teams.ts`), and the stacks are followed over a bounded number of them (`lane-stacks.ts`).
 *
 * The entry `./interactions` hands it to a reader that takes the interactions alone, without zod and
 * nanoid: its files import each other and `types.ts`, which imports nothing.
 */
import {
  type Arrangement,
  type Box,
  CanvasBox,
  CanvasTeams,
  type Facing,
  JsonObject,
  type Pair,
  type Team,
} from "./canvas-teams.js";
import { MAX_LANE_GAP, ServedStacks, type StackedLanes } from "./lane-stacks.js";
import { INTERACTION_MODES, type InteractionMode } from "./types.js";

export { INTERACTION_MODES, MAX_LANE_GAP };
export type { Arrangement, Box, Facing, InteractionMode, StackedLanes };

/** a value as one of the notation's interaction modes, or undefined for anything else */
export function interactionMode(value: unknown): InteractionMode | undefined {
  return INTERACTION_MODES.find((mode) => mode === value);
}

export type Seating = "seated" | "corridor" | "unresolved";

export interface InteractionEnds {
  /** its index in the file's `interactions` */
  readonly index: number;
  /** its id, when the file gives it one as a string */
  readonly id: string | undefined;
  readonly seating: Seating;
  /** the two teams it connects, in reading order (seated and corridor only) */
  readonly between?: readonly [string, string];
  readonly arrangement?: Arrangement;
  /** the lower team of a stacked x-as-a-service, the one that provides */
  readonly provider?: string;
  /** the teams its box overlaps, in the file's order, without one drawn around another of them (`surrounds`) */
  readonly overlaps: readonly string[];
  /** the teams its box overlaps that are drawn around another of them, when there are any: no party to it */
  readonly around?: readonly string[];
}

/** how an interaction sits, and the teams it connects where that says so */
type Seat = Pick<InteractionEnds, "seating" | "between" | "arrangement" | "provider">;

/** an interaction of the file, whose ends are read from the teams around it */
class PlacedInteraction {
  readonly #shape: JsonObject;
  readonly #index: number;

  constructor(shape: JsonObject, index: number) {
    this.#shape = shape;
    this.#index = index;
  }

  endsAmong(teams: CanvasTeams): InteractionEnds {
    const named = { index: this.#index, id: this.#shape.text("id") };
    const box = CanvasBox.ofShape(this.#shape);
    if (!box) return { ...named, seating: "unresolved", overlaps: [] };
    const under = teams.under(box);
    const parties = partiesAmong(under);
    const corridor = parties.length === 0 ? teams.corridorAround(box) : undefined;
    return {
      ...named,
      ...(corridor ? this.#connecting("corridor", corridor) : this.#seatedOn(parties)),
      overlaps: parties.map((team) => team.id),
      ...(parties.length < under.length
        ? { around: under.filter((team) => !parties.includes(team)).map((team) => team.id) }
        : {}),
    };
  }

  #seatedOn(parties: readonly Team[]): Seat {
    const [a, b] = parties;
    if (!a || !b || parties.length > 2) return { seating: "unresolved" };
    const arrangement = a.box.arrangementWith(b.box);
    return this.#connecting("seated", {
      teams: a.box.isReadBefore(b.box, arrangement) ? [a, b] : [b, a],
      arrangement,
    });
  }

  #connecting(seating: Seating, { teams: [first, second], arrangement }: Pair): Seat {
    const provides = arrangement === "stacked" && this.#shape.text("mode") === "x-as-a-service";
    return {
      seating,
      between: [first.id, second.id],
      arrangement,
      ...(provides ? { provider: second.id } : {}),
    };
  }
}

/**
 * Whether `outer` is drawn around `inner`: it holds it whole, edges may meet,
 * and is larger. Two equal boxes are not drawn around each other.
 */
export function surrounds(outer: Box, inner: Box): boolean {
  return CanvasBox.of(outer).surrounds(CanvasBox.of(inner));
}

/**
 * How `a` and `b` face each other: separated (or touching) on one axis and
 * sharing an extent of some width on the other. Undefined when they overlap,
 * sit diagonally, or share an extent of no width.
 */
export function facing(a: Box, b: Box): Facing | undefined {
  return CanvasBox.of(a).facing(CanvasBox.of(b));
}

/**
 * Over more teams than this an interaction is read as it lies, whatever is
 * drawn around what: each of them is compared with each, and a file may lay
 * thousands under one interaction.
 */
const CROWD = 16;

/**
 * The teams among `overlapped`, those an interaction lies over, that can be a
 * party to it: all but the ones drawn around another of them (`surrounds`).
 */
export function partiesAmong<T extends { readonly box: Box }>(
  overlapped: readonly T[],
): readonly T[] {
  if (overlapped.length > CROWD) return overlapped;
  const boxes = overlapped.map((team) => CanvasBox.of(team.box));
  return overlapped.filter((_, n) => !boxes.some((other) => boxes[n]!.surrounds(other)));
}

/**
 * The ends of every interaction of a Team Topology document (any JSON value;
 * a parsed TtDocument as well as a file's raw JSON), one per interaction that
 * is an object, in the file's order.
 */
export function interactionEnds(doc: unknown): InteractionEnds[] {
  const document = JsonObject.of(doc);
  if (!document) return [];
  const teams = new CanvasTeams(CanvasTeams.listedIn(document));
  return document
    .list("interactions")
    .flatMap((shape, index) =>
      shape ? [new PlacedInteraction(shape, index).endsAmong(teams)] : [],
    );
}

/**
 * The lanes each platform serves through a stack, one entry per x-as-a-service that reaches any beyond
 * the lane it is seated on. `ends` are the document's, for a reader that has them already.
 *
 * From the lane it connects, the stack goes up over the stream-aligned teams that end at most 60 above
 * it, share an extent with it and with the platform, and have no other team in between but one drawn
 * around both. A lane that the platform serves through a triangle of its own, or through one whose id
 * comes first, is not named again.
 *
 * In a file of thousands of platforms over thousands of lanes the answer ends after 500,000 teams looked
 * at: the lanes found up to there are named, whatever the order of the file.
 */
export function lanesStackedAbove(
  doc: unknown,
  ends: readonly InteractionEnds[] = interactionEnds(doc),
): StackedLanes[] {
  const document = JsonObject.of(doc);
  return document ? new ServedStacks(CanvasTeams.listedIn(document), ends).all() : [];
}
