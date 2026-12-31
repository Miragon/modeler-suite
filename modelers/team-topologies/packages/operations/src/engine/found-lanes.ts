/**
 * The lanes that a batch found, as its ops left them: every step that draws them
 * (lane-batch.ts) reads here what stood, and puts what it draws into the one scene.
 */
import type { InteractionEnds } from "@miragon/team-topologies-schema-model/interactions";
import type { TeamNode } from "@miragon/team-topologies-schema-model";

import type { DrawnStacks } from "./drawn-stacks.js";
import type { FurtherPlatforms } from "./further-platforms.js";
import type { HubTeams } from "./hub-teams.js";
import type { LaneAsks } from "./lane-asks.js";
import type { LaneExtensions } from "./lane-extensions.js";
import type { LaneGroups } from "./lane-groups.js";
import type { LaneLog } from "./lane-log.js";
import type { SideMates } from "./side-mates.js";
import type { Scene } from "./scene.js";
import type { ServedLanes } from "./served-lanes.js";
import type { Ties } from "./ties.js";

export interface FoundLanes {
  /** what the ops ask of the lanes; which of them leave their stack is known once each op has its own (batch-stacks.ts) */
  readonly asks: LaneAsks;
  /** where everything stands, which takes the new places, and the lines of that */
  readonly scene: Scene;
  readonly log: LaneLog;
  /** the teams as they stood, with the types they have now: all of them, and without the groupings of lanes and those that the ops removed but for the lanes */
  readonly stood: readonly TeamNode[];
  readonly teams: readonly TeamNode[];
  /** the teams drawn around lanes */
  readonly groups: LaneGroups;
  /** the stacks of `teams` */
  readonly drawn: DrawnStacks;
  /** what the interactions connected, and what those connect that the ops left, by the modes they have now */
  readonly endsBefore: ReadonlyMap<string, InteractionEnds>;
  readonly ends: ReadonlyMap<string, InteractionEnds>;
  readonly ties: Ties;
  /** whom the platforms serve by `ends`, and whom without those that a `set` made a service: that names its lane alone, as a connect does */
  readonly served: ServedLanes;
  readonly servedUnnamed: ServedLanes;
  /** who stood under the extension of a lane, and who does by `ends` */
  readonly extensionsBefore: LaneExtensions;
  readonly extensions: LaneExtensions;
  /** the teams at the sides that work with nobody, that no op names, and that lie in no other nor around one: they get out of the way (lane-clearance.ts) */
  readonly idle: ReadonlySet<string>;
  /** the further platforms, as the batch leaves them once each stack has its lanes and platforms (batch-stacks.ts) */
  readonly further: FurtherPlatforms;
  /** the teams at the lanes that one place serves for more than one interaction */
  readonly hubs: HubTeams;
  /** whether a team goes under the end of a lane that it is to work with, where it can: beside it there was no room (engine.ts) */
  readonly isUnder: boolean;
  /** the teams that go with one at the lanes */
  readonly mates: SideMates;
}
