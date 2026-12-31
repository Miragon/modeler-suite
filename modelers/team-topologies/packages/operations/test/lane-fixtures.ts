/** Lane drawings for the tests of the layout modes, and who the platforms of one serve. */
import {
  type InteractionMode,
  type TeamType,
  Topology,
} from "@miragon/team-topologies-schema-model";

import { boxes, MODE_SIZE, parsed, topology } from "./engine-team-topology-fixtures.js";

export type Rect = readonly [x: number, y: number, width: number, height: number];

export const TYPES: Readonly<Record<string, TeamType>> = {
  l: "stream-aligned",
  e: "enabling",
  s: "complicated-subsystem",
  p: "platform",
};

/** an interaction by its mode, its middle and, where it has another than its mode, its size */
export type Sign = readonly [InteractionMode, number, number, (readonly [number, number])?];

/** teams by id, the letter after `team_` their type (l: a lane); interactions by id, centred on a point */
export function drawn(
  teams: Readonly<Record<string, Rect>>,
  interactions: Readonly<Record<string, Sign>> = {},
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
    Object.entries(interactions).map(([id, [mode, x, y, size]]) => {
      const [width, height] = size ?? [MODE_SIZE[mode].width, MODE_SIZE[mode].height];
      return { id: `int_${id}`, mode, x: x - width / 2, y: y - height / 2, width, height };
    }),
  );
}

/** a drawing with a flow of change in it */
export function withFlow(text: string, [x, y, width, height]: Rect): string {
  const flow = { id: "flow_f", label: "F", position: { x, y }, size: { width, height } };
  return Topology.of({ ...parsed(text), flows: [flow] }).text();
}

/** a drawing with a note on nothing in it */
export function withNote(text: string, [x, y]: readonly [number, number]): string {
  const note = { id: "ann_n", text: "N", position: { x, y }, size: { width: 100, height: 34 } };
  return Topology.of({ ...parsed(text), annotations: [note] }).text();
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

/** a drawing with notes in it, by id without `ann_`, and what each is on */
export const noted = (
  text: string,
  notes: Readonly<Record<string, readonly [Rect, attachedTo?: string]>>,
): string => {
  const annotations = Object.entries(notes).map(([id, [[x, y, width, height], attachedTo]]) => ({
    id: `ann_${id}`,
    text: id,
    position: { x, y },
    size: { width, height },
    ...(attachedTo === undefined ? {} : { attachedTo }),
  }));
  return JSON.stringify({ ...parsed(text), annotations });
};
/** where the notes of a text stand, by id without `ann_` */
export const notesAt = (text: string): Record<string, readonly [number, number]> =>
  Object.fromEntries(
    parsed(text).annotations.map(({ id, position }) => [id.slice(4), [position.x, position.y]]),
  );

/** two areas of two lanes over one platform, 60 apart */
export const AREA_TEAMS = {
  l1: L1,
  l2: L2,
  l3: [220, 432, 600, 96],
  l4: [220, 558, 600, 96],
  p: [220, 708, 600, 110],
} as const;
/** the notes that name them, right of all teams */
export const AREA_NOTES = { a: [[844, 150, 160, 222]], b: [[844, 432, 160, 222]] } as const;
export const AREA_SERVES = ["x-as-a-service", 520, 681] as const;
export const AREAS = noted(drawn(AREA_TEAMS, { p: AREA_SERVES }), AREA_NOTES);
