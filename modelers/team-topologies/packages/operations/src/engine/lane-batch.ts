/**
 * What a batch does to a diagram drawn as lanes, worked out as one drawing before the
 * placement pass, which then finds the lanes where they stay (place.ts): whom the platforms
 * serve and the order that says so (stack-order.ts), the stacks and what goes with them
 * (stack-drawing.ts, lane-sides.ts), the one triangle of each platform (triangles.ts).
 * The rest, notes, flows, teams that work with no lane, is the pass's alone.
 */
import type { TeamNode, TextAnnotation } from "@miragon/team-topologies-schema-model";
import type { InteractionEnds } from "@miragon/team-topologies-schema-model/interactions";
import { cut, EngineRefusal, idList, SIDE_WORDS } from "@miragon/modeler-operations";

import { AreaLanes } from "./area-lanes.js";
import { AreaNotes } from "./area-notes.js";
import { TeamArrangement } from "./arrangement.js";
import { type BatchStack, BatchStacks } from "./batch-stacks.js";
import { Box } from "./box.js";
import { type Drawn, DrawnStacks } from "./drawn-stacks.js";
import { PairEnds } from "./ends.js";
import { Followers } from "./follow.js";
import type { FoundLanes } from "./found-lanes.js";
import { FurtherPlatforms } from "./further-platforms.js";
import { HubTeams } from "./hub-teams.js";
import { LaneAsks } from "./lane-asks.js";
import { LaneClearance } from "./lane-clearance.js";
import { LaneExtensions } from "./lane-extensions.js";
import type { LaneGrid } from "./lane-grid.js";
import { LaneGroups } from "./lane-groups.js";
import { LaneLog } from "./lane-log.js";
import { LaneNeighbours } from "./lane-neighbours.js";
import { LanePairs } from "./lane-pairs.js";
import { LaneSides } from "./lane-sides.js";
import { LevelLanes } from "./level-lanes.js";
import { NAMED } from "./named.js";
import { NeighbourSlots } from "./neighbour-slots.js";
import { NoteClearance } from "./note-clearance.js";
import type { OfferedBatches } from "./offered-batches.js";
import { OverPlatforms } from "./over-platforms.js";
import { Parted } from "./parted.js";
import type { BatchParts } from "./parts.js";
import {
  type ConnectRequest,
  type MoveRequest,
  type PlaceRequest,
  RequestRefusals,
} from "./requests.js";
import { Scene } from "./scene.js";
import { ServedLanes } from "./served-lanes.js";
import { SideMates } from "./side-mates.js";
import { StackDrawing } from "./stack-drawing.js";
import { StackOrder } from "./stack-order.js";
import { StackRows } from "./stack-rows.js";
import { Ties } from "./ties.js";
import { Triangles } from "./triangles.js";
import { UnderPlatforms } from "./under-platforms.js";
import { UprightOffer } from "./upright-offer.js";

export class LaneBatch {
  readonly #parts: BatchParts;
  /** the teams before the ops, as they were */
  readonly #teams: readonly TeamNode[];
  /** where everything stood, and of that what the ops left */
  readonly #boxes: ReadonlyMap<string, Box>;
  #standing: ReadonlyMap<string, Box> = new Map();
  readonly #ends: ReadonlyMap<string, InteractionEnds>;
  readonly #served: ServedLanes;
  readonly #groups: LaneGroups;
  readonly #levels: LevelLanes;
  readonly #areas: AreaNotes;
  /** the flows, and the notes on nothing that no lane takes along */
  readonly #loose: Omit<Drawn, "teams">;
  /** the notes on nothing that go with a lane */
  readonly #level: ReadonlySet<string>;
  readonly #log = new LaneLog();
  /** by its id, what became of an element that the lanes took along, and of what goes with one of these */
  #drawn: ReadonlyMap<string, string> = new Map();
  #followed = new Map<string, string>();
  /** the interactions of the pairs that a connect of the batch names, or a `set` that makes a service, and the lanes it moves in their stack */
  readonly #asked = new Map<string, ConnectRequest>();
  readonly #moved = new Set<string>();
  /** the services that the ops ask for, on the teams they name */
  #services: readonly ConnectRequest[] = [];
  /** whom the platforms serve but for the lanes that the ops name, where they name some */
  #unnamed: ServedLanes | undefined;

  /** whether teams go under the end of a lane that they are to work with, not beside it, and whether one could */
  readonly #isUnder: boolean;
  #mayGoUnder = false;

  /** made before the first op runs */
  constructor(parts: BatchParts, isUnder = false) {
    this.#parts = parts;
    this.#isUnder = isUnder;
    const { doc, elements } = parts.draft;
    this.#teams = doc.nodes.map((team) => ({ ...team }));
    this.#boxes = new Map([...elements].map(([id, { shape }]) => [id, Box.of(shape)]));
    this.#ends = new Map(parts.connections.before);
    this.#served = new ServedLanes(doc, { byId: this.#ends });
    this.#groups = new LaneGroups(this.#teams, this.#served);
    this.#levels = new LevelLanes(this.#teams.filter(({ id }) => !this.#groups.has(id)));
    this.#areas = new AreaNotes(doc, this.#levels);
    const free = doc.annotations.filter((n) => n.attachedTo === undefined);
    const level = free.filter((n) => this.#levels.levelWith(n) !== undefined);
    this.#level = new Set(level.map(({ id }) => id));
    const isLoose = ({ id }: TextAnnotation): boolean =>
      !this.#areas.areas.has(id) && !this.#level.has(id);
    this.#loose = { flows: [...doc.flows], notes: free.filter(isLoose) };
  }

  /**
   * Draws the lanes as the ops leave them; `offered`: the batches a refusal may offer. Each step
   * reads what the ones before it settled: what stood, while everything stands there still; the
   * stack that each op goes to, which tells the lanes that leave theirs; the stacks from the top, as
   * a higher one moves those under it; the teams at the lanes, by the lanes' new places; at last
   * what goes along with any of these.
   */
  run(offered?: OfferedBatches): void {
    let found = this.#found(offered);
    let stacks = this.#stacks(found, offered);
    if (this.#groups.release(stacks, found)) {
      found = this.#found(offered);
      stacks = this.#stacks(found, offered);
    }
    this.#lift(found);
    const areas = new AreaLanes(this.#areas.areas, found.asks);
    const grids = this.#drawStacks(found, stacks, areas);
    const reseated = this.#drawSides(found, grids, new UprightOffer(offered));
    this.#settle(found, stacks);
    this.#followed = this.#follow(reseated);
    this.#drawAreas(found.asks.leaving, areas);
  }

  /** the stacks as the ops found them, and whom the platforms served */
  before(): { readonly drawn: DrawnStacks; readonly served: ServedLanes } {
    const teams = { teams: this.#teams, ...this.#loose };
    const served = this.#served;
    return { drawn: new DrawnStacks(teams, served, new Ties({ byId: this.#ends })), served };
  }

  /** whether a team went beside a lane that could go under the end of that */
  get mayGoUnder(): boolean {
    return this.#mayGoUnder;
  }

  /** every stack that the ops change, with the lanes that go below a platform in one of their own */
  #stacks(found: FoundLanes, offered: OfferedBatches | undefined): readonly BatchStack[] {
    const lower = new UnderPlatforms(found, offered).all();
    const stacks = new BatchStacks(found, lower);
    const all = stacks.run(this.#shorter(found));
    this.#mayGoUnder = found.hubs.hasChoice || stacks.hasChoice;
    return all;
  }

  /** the lines of what that changed, once everything has its place and the notes are off what lies there now */
  lines(): string[] {
    const [drawn, followed] = [new Map(this.#drawn), new Map(this.#followed)];
    const areas = new Set(this.#areas.areas.keys());
    const notes = new NoteClearance(this.#parts.draft, this.#standing);
    for (const [id, line] of notes.run(areas, this.#level)) {
      drawn.delete(id);
      if (line === undefined) followed.delete(id);
      else followed.set(id, line);
    }
    return [...drawn.values(), ...this.#log.besides, ...followed.values()];
  }

  /**
   * Once everything has its place: refuses what parts a pair, has a platform serve a lane that no op
   * names where the ops name some, or ends a service with ops that only add and connect (`isMore`).
   * A line says what else the platforms serve now or no longer, and which notes lie on something.
   */
  check(isMore: boolean): string[] {
    const { draft, connections } = this.#parts;
    const { doc } = draft;
    const parted = Parted.in(doc, { byId: connections.before }, true);
    if (parted !== undefined) throw this.#refusal(parted);
    const drawn = new ServedLanes(doc, new PairEnds(doc));
    for (const service of this.#services) this.#checkRead(service, drawn);
    const isAsked = (platform: string, lane: string): boolean =>
      this.#asked.has(PairEnds.keyOf(platform, lane));
    if (isMore) this.#served.refuseLess(drawn);
    const isRemoved = (id: string): boolean => !this.#isStill(id) && !draft.isAnew(id);
    // a move has a lane share the lot of the others there, but for the service that the batch ended
    const isJoined = (platform: string, lane: string): boolean =>
      this.#moved.has(lane) && !this.#served.lanesOf(platform).has(lane);
    const isNamed = (platform: string, lane: string): boolean =>
      isJoined(platform, lane) || isAsked(platform, lane);
    this.#unnamed?.refuseUnasked(drawn, { isAsked: isNamed, isRemoved }, this.#services);
    // that of a `set` names no team, but where another triangle stands for it now (stand-in.ts)
    const isSaid = (platform: string, lane: string): boolean => {
      const request = this.#asked.get(PairEnds.keyOf(platform, lane));
      return (
        request !== undefined && (request.verb === undefined || !draft.elements.has(request.id))
      );
    };
    return [
      ...this.#served.linesOfChange(drawn, { isAsked: isSaid, isRemoved }),
      ...drawn.linesOfStill(
        connections.ended.filter((pair) => !isAsked(...pair) && !pair.some(isRemoved)),
      ),
      ...new NoteClearance(draft, this.#standing).lines(),
    ];
  }

  // ── what stood ──

  #found(offered: OfferedBatches | undefined): FoundLanes {
    const { draft, requests, connections } = this.#parts;
    this.#standing = new Map([...this.#boxes].filter(([id]) => this.#isStill(id)));
    const stood = this.#teamsNow();
    const teams = stood
      .filter(
        ({ id, type }) =>
          (this.#isStill(id) || type === "stream-aligned") && !this.#groups.hasLeft(id),
      )
      .map((team) => this.#groups.asTeam(team));
    const scene = Scene.of(draft.doc, draft.unplaced, draft.began, draft.leaving);
    requests.keepLastMoves((id) => draft.typeOf(id) === "stream-aligned");
    requests.drop((r) => r.kind === "move" && this.#isThere(r, scene));
    const connects = requests.all.filter((r) => r.kind === "connect");
    // a team that stays under the end of a lane that it works with now is drawn as when it served that
    const staying = connections.stacked(this.#ends, this.#isUnder ? connects : []);
    const ends = new Map([...this.#endsStill(), ...staying]);
    for (const connect of connects) this.#asked.set(PairEnds.keyOf(...connect.ends), connect);
    this.#services = connects.filter(({ id }) => draft.interaction(id).mode === "x-as-a-service");
    const doc = { ...draft.doc, nodes: teams };
    const servedBy = (byId: ReadonlyMap<string, InteractionEnds>): ServedLanes =>
      new ServedLanes(doc, { byId }, (id) => this.#groups.drawnIn(id));
    const single = teams.filter(({ id }) => !this.#groups.has(id));
    const served = servedBy(ends);
    const unnamed = new Map(ends);
    for (const { id } of connects) unnamed.delete(id);
    const servedUnnamed = unnamed.size === ends.size ? served : servedBy(unnamed);
    const isThere = (r: ConnectRequest): boolean => staying.has(r.id) || this.#isBeside(r, scene);
    const asked = requests.all.filter((r) => r.kind !== "connect" || !isThere(r));
    const asks = new LaneAsks(draft, asked, connections.confirmed, ends);
    if (asks.namesServed) this.#unnamed = new ServedLanes(doc, { byId: unnamed });
    asks.leave(this.#teams.filter((team) => this.#leavesAsOther(team)).map(({ id }) => id));
    const ties = new Ties({ byId: ends });
    const left = stood.filter(({ id }) => this.#groups.hasLeft(id));
    const drawn = new DrawnStacks({ teams: single, left, ...this.#loose }, served, ties);
    const tiesBefore = new Ties({ byId: this.#ends });
    const extensions = new LaneExtensions(scene.teams(), ties, { drawn, served });
    const isFree = (id: string): boolean =>
      asks.isIdle(id) && scene.around(id).length === 0 && scene.inside(id).length === 0;
    const further = {
      ...{ asks, drawn, ties, extensions },
      ...{ servedBefore: this.#served, servedUnnamed },
    };
    const idle = new Set(scene.teams().flatMap(({ id }) => (isFree(id) ? [id] : [])));
    const at = { asks, scene, log: this.#log, stood, groups: this.#groups, ties, idle };
    const extensionsBefore = new LaneExtensions(stood, tiesBefore, { drawn, served: this.#served });
    return {
      ...at,
      teams: single,
      drawn,
      endsBefore: this.#ends,
      ends,
      served,
      servedUnnamed,
      extensionsBefore,
      extensions,
      further: new FurtherPlatforms(further, offered),
      hubs: new HubTeams({ asks, ties, scene, served, extensionsBefore }),
      isUnder: this.#isUnder,
      mates: new SideMates(at),
    };
  }

  /** what the interactions connect that the topology had and the ops left, a new mode of theirs read too */
  #endsStill(): ReadonlyMap<string, InteractionEnds> {
    const still = new Map<string, InteractionEnds>();
    for (const [id, { provider: _, ...ends }] of this.#ends) {
      if (!this.#isStill(id)) continue;
      const isService = this.#parts.draft.interaction(id).mode === "x-as-a-service";
      // a service has its provider below: two side by side read as none (interactions.ts of the schema model)
      const lower = isService && ends.arrangement === "stacked" ? ends.between?.[1] : undefined;
      still.set(id, lower === undefined ? ends : { ...ends, provider: lower });
    }
    return still;
  }

  /** the teams as they stood, with the types they have now, but for the lanes that leave as another team */
  #teamsNow(): TeamNode[] {
    const { elements } = this.#parts.draft;
    return this.#teams.map((team) => {
      if (!this.#isStill(team.id) || this.#leavesAsOther(team)) return team;
      const { shape } = elements.get(team.id)!;
      return { ...team, type: (shape as TeamNode).type };
    });
  }

  /** whether the ops made another team of a lane that they put beside something: it leaves its stack as a lane does */
  #leavesAsOther({ id, type }: TeamNode): boolean {
    const { draft, requests } = this.#parts;
    const isOther = !TeamArrangement.isRow(draft.typeOf(id));
    const isBeside = requests.all.some(
      (r) =>
        r.kind === "move" &&
        r.ids.includes(id) &&
        (r.hint.side === "leftOf" || r.hint.side === "rightOf"),
    );
    return type === "stream-aligned" && this.#isStill(id) && isOther && isBeside;
  }

  /**
   * Whether a move puts lanes where they stand already, beside something or above or below what is in
   * no stack: they stay in theirs. What the batch moves too is elsewhere by then.
   */
  #isThere({ ids, hint }: MoveRequest, scene: Scene): boolean {
    const { draft } = this.#parts;
    const { anchor, side } = hint;
    const isBeside = side === "leftOf" || side === "rightOf";
    if (![...ids, anchor].every((id) => this.#isStill(id)) || this.#isMoved(anchor)) return false;
    if (!isBeside && TeamArrangement.isRow(draft.typeOf(anchor))) return false;
    if (!ids.every((id) => draft.typeOf(id) === "stream-aligned")) return false;
    const group = Box.around(ids.map((id) => scene.box(id)))!;
    return group.is(new Box(new NeighbourSlots(scene).of(ids, group.size, hint).rect));
  }

  /** whether a connect has a lane work with a platform that it stands beside already: neither takes another place for that */
  #isBeside({ id, ends }: ConnectRequest, scene: Scene): boolean {
    const { draft } = this.#parts;
    const types = ends.map((team) => draft.typeOf(team)).sort();
    if (types[0] !== "platform" || types[1] !== "stream-aligned") return false;
    if (!ends.every((team) => scene.isPlaced(team) && !this.#isMoved(team))) return false;
    const [a, b] = [scene.box(ends[0]), scene.box(ends[1])];
    const { mode, size } = draft.interaction(id);
    return mode !== "x-as-a-service" && a.isLevel(b) && scene.areFacing(ends, size);
  }

  /** whether an op moves a team */
  #isMoved(team: string): boolean {
    const { requests } = this.#parts;
    return requests.all.some((r) => r.kind === "move" && r.ids.includes(team));
  }

  /**
   * The lanes that leave their stack are in nobody's way from here on, but for one that a person drew
   * around another team or in one, and one that a connect before its move names, which sits on it there
   */
  #lift({ asks, scene }: FoundLanes): void {
    const { draft, requests } = this.#parts;
    const isMovedFirst = (id: string): boolean => {
      const names = (r: PlaceRequest): boolean =>
        r.kind === "move" ? r.ids.includes(id) : r.kind === "connect" && r.ends.includes(id);
      return requests.all.find(names)?.kind === "move";
    };
    for (const id of asks.leaving)
      if (isMovedFirst(id) && scene.around(id).length === 0 && scene.inside(id).length === 0)
        draft.lift(id);
  }

  /** whether the topology has what it had by that id */
  #isStill(id: string): boolean {
    const { elements, fresh } = this.#parts.draft;
    return elements.has(id) && !fresh.has(id);
  }

  #rows({ lanes }: BatchStack): StackRows {
    const boxes = lanes.map((id) => this.#boxes.get(id)!);
    return new StackRows(
      lanes.map((id, i) => ({
        id,
        gap: i === 0 ? 0 : Box.hundredths(boxes[i]!.y - boxes[i - 1]!.bottom),
        isServed: this.#served.isServed(id),
      })),
    );
  }

  // ── the stacks ──

  /** the lanes whose stack may have to close: those that the ops removed, and those that lost a team under their end */
  #shorter({ teams, extensionsBefore, extensions }: FoundLanes): string[] {
    const ids = teams.map(({ id }) => id);
    const isShorter = (id: string): boolean =>
      extensionsBefore.reached(id).length > extensions.reached(id).length;
    return [...ids.filter((id) => !this.#isStill(id)), ...ids.filter(isShorter)];
  }

  /**
   * The lanes in their order, their platforms and what goes with them; the grid of its stack, by the
   * lane. The order says whom a platform serves, so it comes before the places, and the one triangle
   * goes on the lane that is lowest then.
   */
  #drawStacks(
    found: FoundLanes,
    stacks: readonly BatchStack[],
    areas: AreaLanes,
  ): ReadonlyMap<string, LaneGrid> {
    const { leaving, joining } = found.asks;
    const drawing = new StackDrawing(found);
    const triangles = new Triangles(this.#parts, found.ends);
    const neighbours = new LaneNeighbours(found, areas);
    const isGone = (id: string): boolean =>
      !this.#isStill(id) || leaving.has(id) || joining.has(id);
    for (const stack of stacks) {
      const rows = this.#rows(stack);
      const order = new StackOrder({ ...stack, rows }, found, neighbours);
      const near = new Set(rows.lowestRun.map(({ id }) => id));
      order.run(isGone);
      const lanes = rows.all.map(({ id }) => id);
      this.#groups.take(stack, lanes, found);
      rows.settle((a, b) => this.#groups.between(a, b) === undefined && areas.areTogether(a, b));
      order.makeRoom();
      this.#groups.makeRoom(rows, found);
      found.further.settle(stack, rows);
      drawing.draw(stack, rows.all);
      this.#move(stack, rows);
      const lowest = rows.all.at(-1)?.id;
      // a platform that no lane is left over keeps its triangle where it is, for the placement to judge
      if (lowest === undefined) continue;
      for (const platform of order.serving)
        triangles.seat(platform, { lanes: stack.lanes, lowest }, order.connectsOf(platform));
      for (const platform of stack.further) {
        const lanes = found.extensionsBefore.further.get(platform) ?? stack.lanes;
        const at = found.further.lowestOf(platform);
        if (at === undefined) continue;
        triangles.seat(platform, { lanes, lowest: at }, order.connectsOf(platform));
      }
      const { asks } = found;
      const named = [...asks.services.values()].flat().map(({ ends }) => ends[1]);
      const isNear = (id: string): boolean =>
        !named.includes(id) && (asks.isNew(id) || near.has(id));
      for (const platform of order.serving)
        if (order.connectsOf(platform).length > 0) this.#sayLeftOut(platform, stack, rows, isNear);
    }
    triangles.removeLeft();
    this.#groups.draw(found);
    return drawing.grids;
  }

  /**
   * A line where the ops name lanes for a platform and leave out others that stood right over it
   * or that they add, for any platform: who has another one take over may mean them all
   */
  #sayLeftOut(
    platform: string,
    { moves }: BatchStack,
    { all, unserved }: StackRows,
    isNear: (lane: string) => boolean,
  ): void {
    // whom a platform that stays serves no longer has a line of its own
    const isSaid = (lane: string): boolean =>
      moves.some(({ ids }) => ids.includes(lane)) ||
      this.#served.servingOf(lane).some((p) => this.#isStill(p));
    const ids = all.map(({ id }) => id);
    const isApart = (lane: string): boolean =>
      this.#groups.between(lane, ids[unserved]!) !== undefined;
    const left = ids.slice(0, unserved).filter((id) => isNear(id) && !isSaid(id) && !isApart(id));
    if (left.length === 0) return;
    const [stand, them] = left.length === 1 ? ["stands", "it"] : ["stand", "them"];
    this.#log.also(
      `${cut(platform)} serves ${idList(ids.slice(unserved), NAMED, "and")} only; ${idList(left, NAMED, "and")} ${stand} ` +
        `above the gap, connect ${them} too if the platform serves ${them}`,
    );
  }

  /** a line for each lane that stands where its move puts it: one that a platform is to serve alone goes below the others, one that is served no longer above those that are */
  #move({ moves, below, under = below }: BatchStack, rows: StackRows): void {
    const { all, unserved } = rows;
    const at = (id: string): number => rows.indexOf(id);
    for (const { ids, hint } of moves)
      for (const id of ids) {
        this.#moved.add(id);
        if (!this.#isStill(id)) continue;
        const isOverPlatform = at(hint.anchor) < 0 && hint.anchor !== under;
        const isAbove = isOverPlatform || at(id) < at(hint.anchor);
        const isToServed = at(hint.anchor) < 0 || at(hint.anchor) >= unserved;
        const first = all[unserved]?.id;
        if (first !== undefined && isToServed && at(id) < unserved && this.#served.isServed(id))
          this.#log.did(
            id,
            `moved ${cut(id)} above ${cut(first)}, over a gap, as no platform serves it there`,
          );
        else if (isAbove === (hint.side === "above"))
          this.#log.did(id, `moved ${cut(id)} ${SIDE_WORDS[hint.side]} ${cut(hint.anchor)}`);
      }
  }

  // ── what is at the lanes ──

  /** the teams beside the lanes and under them, those that these come to lie on, and what connects them; the ids of what got another seat */
  #drawSides(
    found: FoundLanes,
    grids: ReadonlyMap<string, LaneGrid>,
    upright: UprightOffer,
  ): ReadonlySet<string> {
    const { scene, asks, ends, ties, served } = found;
    const over = new OverPlatforms(found);
    const sides = new LaneSides(found, upright, over.teams);
    sides.draw(grids);
    over.draw(sides);
    found.mates.draw();
    this.#groups.draw(found);
    new LaneClearance(found, this.#standing).run(asks.leaving, ties, served);
    const pairs = new LanePairs(this.#parts, scene, {
      stood: this.#boxes,
      before: this.#standing,
    });
    pairs.run(asks, ends);
    this.#carry(scene, pairs.reseated);
    return pairs.reseated;
  }

  /** a triangle on another lane goes as far as its platform: that is its place where it has no seat of its own (follow.ts); so does one that lay on more than two teams */
  #carry(scene: Scene, reseated: ReadonlySet<string>): void {
    for (const [id, { between, overlaps }] of this.#parts.connections.before) {
      const isLoose = between === undefined;
      if (!isLoose && (reseated.has(id) || !this.#isOnAnother(id))) continue;
      const platform = overlaps.find((team) => scene.team(team)?.type === "platform");
      if (platform === undefined) continue;
      const shift = Box.shift(this.#boxes.get(platform)!, scene.box(platform));
      scene.put(id, this.#boxes.get(id)!.movedBy(shift));
      if (isLoose) this.#log.did(id, `moved ${cut(id)} with ${cut(platform)}`);
    }
  }

  /** whether a platform's triangle sits on another lane than before the batch, which the report says (triangles.ts) */
  #isOnAnother(id: string): boolean {
    const [lane, platform] = this.#parts.connections.before.get(id)?.between ?? [];
    const was = this.#ends.get(id);
    // one that serves no more may have its lane below the platform now
    return platform !== undefined && was?.provider === platform && lane !== was.between?.[0];
  }

  /** whether a triangle that went along with its platform reaches the lane it is to sit on, as it was drawn */
  #isOnLane(id: string): boolean {
    const { draft, connections } = this.#parts;
    const [lane] = connections.before.get(id)!.between!;
    const sits = Box.of(draft.interaction(id));
    return sits.overlaps(Box.of(draft.elements.get(lane)!.shape));
  }

  // ── what follows ──

  /** the placement pass finds all that where it stands now, and the moves of it done */
  #settle({ scene, asks }: FoundLanes, stacks: readonly BatchStack[]): void {
    const { draft, requests } = this.#parts;
    scene.write();
    for (const id of scene.given.keys()) draft.placed(id);
    requests.drop((r) => this.#isDone(r, stacks, asks));
    this.#drawn = this.#log.lines(scene, this.#standing);
  }

  /**
   * Whether the drawing did what a move asks for: of a lane, of a team the batch added, which it
   * says the place of, or of a platform below a lane that it stands under with others between
   */
  #isDone(request: PlaceRequest, stacks: readonly BatchStack[], asks: LaneAsks): boolean {
    const { fresh, unplaced, elements } = this.#parts.draft;
    if (request.kind !== "move") return false;
    const { ids, op, hint } = request;
    // one that found its place taken stands where it stood
    const isAway = (id: string): boolean =>
      asks.isArriving(id) && this.#boxes.get(id)?.is(Box.of(elements.get(id)!.shape)) === true;
    const isUnder = ({ lanes, added, platforms }: BatchStack): boolean =>
      hint.side === "below" &&
      (lanes.includes(hint.anchor) || added.some((lane) => lane.id === hint.anchor)) &&
      ids.every((id) => platforms.includes(id) && !isAway(id));
    return (
      ids.every((id) => fresh.has(id) && !unplaced.has(id)) ||
      stacks.some((stack) => isUnder(stack) || stack.moves.some((move) => move.op === op))
    );
  }

  /** a line for each interaction and note that went along, but for those the report speaks of, `reseated` ones among them */
  #follow(reseated: ReadonlySet<string>): Map<string, string> {
    const { draft, connections } = this.#parts;
    const { nodes, interactions, annotations } = draft.doc;
    // one that left its stack as another team still has its old position
    const isAway = (id: string): boolean => draft.leaving.has(id) || draft.unplaced.has(id);
    const placed = {
      ...draft.doc,
      nodes: nodes.filter(({ id }) => !isAway(id)),
      interactions: interactions.filter(
        ({ id }) => !connections.before.get(id)?.between?.some(isAway),
      ),
      // a note that has no place yet follows nothing
      annotations: annotations.filter(({ id }) => !draft.unplaced.has(id)),
    };
    const ends = { byId: connections.before };
    const followers = new Followers(placed, ends, this.#standing, this.#levels);
    const lines = followers.run((id) => this.#isOnAnother(id) && !this.#isOnLane(id));
    return new Map([...lines].filter(([id]) => !this.#isOnAnother(id) && !reseated.has(id)));
  }

  /** the notes of areas beside their lanes, but for those that a move puts `elsewhere` */
  #drawAreas(elsewhere: ReadonlySet<string>, areas: AreaLanes): void {
    const { doc, unplaced } = this.#parts.draft;
    const placed = {
      nodes: doc.nodes.filter(({ id }) => !unplaced.has(id) && !elsewhere.has(id)),
      annotations: doc.annotations,
    };
    const { lines, besides } = this.#areas.draw(placed, areas);
    for (const [id, line] of lines) this.#followed.set(id, line);
    for (const line of besides) this.#log.also(line);
  }

  /** refuses a service that the drawing does not say: a move of the batch puts its provider beside the lane, or a platform reaches under other lanes of its stack alone, as far as the grouping around these goes */
  #checkRead(service: ConnectRequest, drawn: ServedLanes): void {
    const { ends, verb = "connect" } = service;
    const [provider, consumer] = ends;
    if (drawn.lanesOf(provider).has(consumer) || drawn.isDirect(provider, consumer)) return;
    const served = [...drawn.lanesOf(provider)];
    const edge = served.flatMap((lane) => this.#groups.between(lane, consumer) ?? [])[0];
    const why = edge === undefined ? "" : `: the edge of ${cut(edge)} lies between`;
    const what =
      `${cut(provider)} would not stand below ${cut(consumer)}, and so not read as serving it${why}; ` +
      `leave this ${verb} out`;
    throw new RequestRefusals(service).refusal("not-facing", what, "model", { ids: ends });
  }

  #refusal(parted: Parted): EngineRefusal {
    const { first, pair, connecting, soWould, ids } = parted;
    const what = pair
      ? `the lanes that this batch asks for would part ${cut(first)} from ${cut(pair[0])} and ${cut(pair[1])}`
      : `the lanes that this batch asks for would ${connecting}`;
    const message = `${what}${soWould}; ${this.#parts.connections.wayPast(first)}`;
    return new EngineRefusal("pair-broken", message, "model", { ids });
  }
}
