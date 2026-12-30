/** Lane drawings for the tests of the layout modes, and who the platforms of one serve. */
import {
  type InteractionMode,
  type TeamType,
  Topology,
} from "@miragon/team-topologies-schema-model";

import { boxes, MODE_SIZE, parsed, topology } from "./engine-team-topology-fixtures.js";

export type Rect = readonly [x: number, y: number, width: number, height: number];

const TYPES: Readonly<Record<string, TeamType>> = {
  l: "stream-aligned",
  e: "enabling",
  s: "complicated-subsystem",
  p: "platform",
};

/** teams by id, the letter after `team_` their type (l: a lane); interactions by id, centred on a point */
export function drawn(
  teams: Readonly<Record<string, Rect>>,
  interactions: Readonly<Record<string, readonly [InteractionMode, number, number]>> = {},
): string {
  return topology(
    Object.entries(teams).map(([id, [x, y, width, height]]) => ({
      id: `team_${id}`,
      type: TYPES[id[0]!]!,
      x,
      y,
      width,
      height,
    })),
    Object.entries(interactions).map(([id, [mode, x, y]]) => ({
      id: `int_${id}`,
      mode,
      x: x - MODE_SIZE[mode].width / 2,
      y: y - MODE_SIZE[mode].height / 2,
    })),
  );
}

/** the lanes platforms serve, each through its triangle or a stack over it, as the schema model reads them */
export const servedIn = (text: string): string[] => {
  const topology = Topology.of(parsed(text));
  const { nodes, interactions } = topology.document;
  const platforms = new Set(nodes.filter((t) => t.type === "platform").map((t) => t.id));
  const services = interactions.flatMap((i) => {
    const [lane, platform] = topology.partiesOf(i);
    if (i.mode !== "x-as-a-service" || !lane || !platform || !platforms.has(platform.id)) return [];
    return [lane, ...topology.lanesServedAbove(i)].map(
      (served) => `${platform.id.slice(5)} > ${served.id.slice(5)}`,
    );
  });
  return [...new Set(services)].sort();
};

/** the teams of a text by id without `team_` */
export const teamsAt = (text: string): Record<string, Rect> =>
  Object.fromEntries(
    boxes(text).flatMap(({ id, x, y, width, height }) =>
      id.startsWith("team_") ? [[id.slice(5), [x, y, width, height]]] : [],
    ),
  );

// the guide's three lanes over a platform that serves them
export const L1: Rect = [220, 150, 600, 96];
export const L2: Rect = [220, 276, 600, 96];
export const L3: Rect = [220, 402, 600, 96];
export const LANES = { l1: L1, l2: L2, l3: L3 } as const;
export const P: Rect = [220, 552, 600, 110];
export const SERVES = ["x-as-a-service", 520, 525] as const;
