/**
 * The lanes a platform serves through a stack: which stream-aligned teams stand on one another over it.
 * Per the drawing guide of the tt-format skill a platform under a stack of lanes serves every lane of it
 * through the one triangle in the lowest. The skill's checker holds a copy of the rule.
 */
import { CanvasBox, CanvasTeams, type Team } from "./canvas-teams.js";
import type { TeamType } from "./types.js";

/** the lanes a platform serves through an interaction beyond the one that it is seated on */
export interface StackedLanes {
  /** the interaction's index in the file's `interactions` */
  readonly index: number;
  /** its id, when the file gives it one as a string */
  readonly id: string | undefined;
  /** the platform, `provider` of the interaction's ends */
  readonly provider: string;
  /** the lane the interaction connects it to, the lowest of the stack */
  readonly consumer: string;
  /** the lanes stacked above that one, the nearest first; never empty */
  readonly lanes: readonly string[];
}

/** a team drawn as a lane, and the one that provides to a stack of them */
const LANE: TeamType = "stream-aligned";
const PLATFORM: TeamType = "platform";

/**
 * Lanes of one stack lie at most this far apart. The drawing guide of the tt-format skill puts 30
 * between two lanes and 60 between two areas of one stack, and starts another group at 120.
 */
export const MAX_LANE_GAP = 60;

/**
 * How many teams the stacks of a document are followed over, counted each time one is looked at. A
 * file may lay thousands of platforms under thousands of lanes, each platform serving each lane: what
 * is found up to here is named, the rest is not. A diagram stays below: 100 platforms that each serve
 * 1,000 lanes take 300,000.
 */
const MAX_LOOKS = 500_000;

/** the stream-aligned teams of a document that stand on one another as lanes */
class LaneStacks {
  readonly #teams: CanvasTeams;
  /** what stands near each lane, searched once however many triangles come by it */
  readonly #near = new Map<Team, readonly Team[]>();
  #looks = MAX_LOOKS;

  constructor(teams: readonly Team[]) {
    this.#teams = new CanvasTeams(teams);
  }

  /**
   * The lanes over `consumer`, the lane an interaction connects to `platform`, that `platform` serves
   * through it: from each lane up to the next, the nearest first. None where the platform stands beside
   * the lane it serves, not below it.
   */
  above(consumer: Team, platform: Team): readonly Team[] {
    if (!LaneStacks.#overlapAcross(consumer, platform)) return [];
    const reached = new Set([consumer]);
    // a set hands on what is added to it while it is walked: the lanes found lead to the next ones
    for (const lane of reached) {
      for (const upper of this.#directlyAbove(lane, platform)) reached.add(upper);
    }
    reached.delete(consumer);
    return [...reached].sort(
      (p, q) => q.box.down.to - p.box.down.to || LaneStacks.compareIds(p.id, q.id),
    );
  }

  /** by code unit, as the format sorts a file */
  static compareIds(p: string, q: string): number {
    if (p === q) return 0;
    return p < q ? -1 : 1;
  }

  static #overlapAcross(p: Team, q: Team): boolean {
    return p.box.across.gapTo(q.box.across) < 0;
  }

  #directlyAbove(lane: Team, platform: Team): readonly Team[] {
    if (this.#looks <= 0) return [];
    const near = this.#near.get(lane) ?? this.#nearTo(lane);
    this.#looks -= near.length;
    return near.filter((upper) => {
      if (upper.type !== LANE || this.#looks <= 0) return false;
      const gap = lane.box.down.distanceFrom(upper.box.down);
      if (gap < 0 || gap > MAX_LANE_GAP) return false;
      return LaneStacks.#overlapAcross(upper, platform) && this.#isFreeBetween(upper, lane, near);
    });
  }

  /**
   * The teams over the lane that share an extent with it: from the lowest up, so that what stands in the
   * way of one comes before it, and level ones by id, so that the file's order decides nothing.
   */
  #nearTo(lane: Team): readonly Team[] {
    const near = [...this.#teams.under(LaneStacks.#reachOver(lane))].sort(
      (p, q) => q.box.down.to - p.box.down.to || LaneStacks.compareIds(p.id, q.id),
    );
    this.#near.set(lane, near);
    return near;
  }

  /** the lane's extent over the widest gap there may be, a little further each way for edges that touch it */
  static #reachOver({ box }: Team): CanvasBox {
    const height = MAX_LANE_GAP + 2;
    return CanvasBox.of({ x: box.x, y: box.y - MAX_LANE_GAP - 1, width: box.width, height });
  }

  /** whether no other team lies in the gap between the two, but one drawn around both; `near`: from the lowest up */
  #isFreeBetween(upper: Team, lane: Team, near: readonly Team[]): boolean {
    const shared = upper.box.across.sharedWith(lane.box.across);
    const gap = [upper.box.down.to, lane.box.down.from] as const;
    for (const { box } of near) {
      // it ends above the gap, and so does every team after it
      if (box.down.to <= gap[0]) return true;
      this.#looks -= 1;
      if (!box.down.reachesInto(gap) || !box.across.reachesInto(shared)) continue;
      if (!box.contains(lane.box) || !box.contains(upper.box)) return false;
    }
    return true;
  }
}

/** of an interaction's ends (`InteractionEnds`), what says whom it serves */
interface ServiceEnds {
  readonly index: number;
  readonly id: string | undefined;
  readonly between?: readonly [string, string];
  readonly provider?: string;
}

/** a platform's x-as-a-service seated on a lane, which may stand under others */
interface LaneService {
  readonly index: number;
  readonly id: string | undefined;
  readonly platform: Team;
  readonly lane: Team;
}

/** what the platforms of a document serve through the stacks over them */
export class ServedStacks {
  readonly #services: readonly LaneService[];
  readonly #stacks: LaneStacks;
  /** by a platform's id the ids it serves: those with a triangle of their own, then the lanes as they are found */
  readonly #served = new Map<string, Set<string>>();

  constructor(teams: readonly Team[], ends: readonly ServiceEnds[]) {
    const byId = new Map(teams.map((team) => [team.id, team]));
    this.#services = ends.flatMap(({ index, id, between, provider }) => {
      if (!between || provider === undefined) return [];
      this.#servedBy(provider).add(between[0]);
      const [lane, platform] = [byId.get(between[0]), byId.get(provider)];
      return lane?.type === LANE && platform?.type === PLATFORM
        ? [{ index, id, platform, lane }]
        : [];
    });
    this.#stacks = new LaneStacks(this.#services.length > 0 ? teams : []);
  }

  /** an entry per interaction that reaches a lane beyond its own, in the file's order */
  all(): StackedLanes[] {
    // by id, so that who names a lane two of them reach does not hang on the file's order
    return [...this.#services]
      .sort((p, q) => LaneStacks.compareIds(p.id ?? "", q.id ?? ""))
      .flatMap(({ index, id, platform, lane }) => {
        const lanes = this.#newlyServed(platform.id, this.#stacks.above(lane, platform));
        const [provider, consumer] = [platform.id, lane.id];
        return lanes.length > 0 ? [{ index, id, provider, consumer, lanes }] : [];
      })
      .sort((p, q) => p.index - q.index);
  }

  #servedBy(provider: string): Set<string> {
    const known = this.#served.get(provider);
    if (known) return known;
    const served = new Set<string>();
    this.#served.set(provider, served);
    return served;
  }

  #newlyServed(provider: string, lanes: readonly Team[]): readonly string[] {
    const served = this.#servedBy(provider);
    const found = new Set(lanes.map(({ id }) => id).filter((id) => !served.has(id)));
    for (const id of found) served.add(id);
    return [...found];
  }
}
