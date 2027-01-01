/** Batches on lane drawings for the tests of the engine: the ops in short, and what a batch makes of a drawing. */
import assert from "node:assert/strict";
import { test } from "vitest";

import { Rectangle } from "@miragon/modeler-operations";
import type { Ops } from "@miragon/modeler-operations/conformance";
import type { InteractionMode } from "@miragon/team-topologies-schema-model";
import { surrounds } from "@miragon/team-topologies-schema-model/interactions";

import {
  endsOf,
  graphChanges,
  MODE_SIZE,
  parsed,
  rectOf,
  TOPOLOGY,
} from "./engine-team-topology-fixtures.js";
import { drawn, LANES, P, type Rect, servedIn, SERVES, teamsAt, TYPES } from "./lane-fixtures.js";

type Op = Ops[number];

/** a new team, the first letter of its id its type */
export const add = (id: string, more: Op = {}): Op => ({
  op: "add",
  kind: TYPES[id[0]!]!,
  name: id.toUpperCase(),
  id: `team_${id}`,
  ...more,
});
/** `provider` serves `consumer` */
export const use = (provider: string, consumer: string, more: Op = {}): Op => ({
  op: "connect",
  mode: "x-as-a-service",
  provider: `team_${provider}`,
  consumer: `team_${consumer}`,
  ...more,
});
export const work = (a: string, b: string, mode: InteractionMode = "collaboration"): Op => ({
  op: "connect",
  mode,
  between: [`team_${a}`, `team_${b}`],
});
export const help = (enabling: string, lane: string): Op => work(enabling, lane, "facilitating");
export const remove = (...ids: string[]): Op => ({ op: "remove", ids });
export const retype = (id: string, kind: string): Op => ({ op: "retype", id: `team_${id}`, kind });
export const set = (id: string, mode: string): Op => ({ op: "set", id, set: { mode } });
export const move = (ids: readonly string[], side: string, anchor: string): Op => ({
  op: "move",
  ids: ids.map((id) => `team_${id}`),
  [side]: `team_${anchor}`,
});

/** the guide's three lanes, all served by a platform */
export const THREE = drawn({ ...LANES, p: P }, { p: SERVES });
/** the first of them stands above the break: the platform serves the other two */
export const ONE_OFF = drawn(
  { l1: [220, 90, 600, 96], l2: LANES.l2, l3: LANES.l3, p: P },
  { p: SERVES },
);
/** three lanes over a platform that serves nobody yet */
export const IDLE = drawn({ ...LANES, p: P });

/** the three with an enabling team beside the first two and a subsystem beside the second */
export const SIDES = drawn(
  { ...LANES, p: P, e: [40, 150, 120, 222], s: [880, 249, 170, 150] },
  {
    p: SERVES,
    e1: ["facilitating", 190, 198],
    e2: ["facilitating", 190, 324],
    s: ["collaboration", 850, 324],
  },
);
/** the lowest lane, extended over a subsystem that serves it */
export const UNDER = drawn(
  { ...LANES, l3: [220, 402, 830, 96], p: P, s: [880, 552, 170, 150] },
  { p: SERVES, s: ["x-as-a-service", 965, 525] },
);
/** a subsystem right of the lowest lane, over the end of the platform that it runs on */
export const ON_PLATFORM = drawn(
  { ...LANES, p: [220, 552, 830, 110], s: [880, 375, 170, 150] },
  { p: SERVES, sp: ["x-as-a-service", 965, 538], s: ["collaboration", 850, 450] },
);
/** an enabling team beyond the one that helps the first lane */
export const BEYOND = drawn(
  { ...LANES, p: P, e: [40, 138, 120, 120], e2: [-140, 138, 120, 120] },
  { p: SERVES, e1: ["facilitating", 190, 198], ee: ["facilitating", 10, 198] },
);

/** what a batch made of a drawing */
export interface Drawn {
  /** the teams that stand somewhere else now, and the new ones */
  readonly teams: Readonly<Record<string, Rect>>;
  /** who works with whom: `>` serves, `~` helps, `-` works with; an interaction higher than its kind with its height; and who stands `in` another team */
  readonly reads: string;
  readonly lines: readonly string[];
}

const SIGNS: Readonly<Record<InteractionMode, string>> = {
  "x-as-a-service": ">",
  facilitating: "~",
  collaboration: "-",
};

/** the platforms with all the lanes they serve, the pairs of the other interactions, and the teams drawn inside others */
function reads(text: string): string {
  const doc = parsed(text);
  const byPlatform = new Map<string, string[]>();
  for (const service of servedIn(text)) {
    const [platform, lane] = service.split(" > ") as [string, string];
    byPlatform.set(platform, [...(byPlatform.get(platform) ?? []), lane]);
  }
  const others = [...endsOf(doc)].flatMap(([id, { between, provider }]) => {
    if (between === undefined) return [`${id} on nothing`];
    const { mode, size } = doc.interactions.find((i) => i.id === id)!;
    const [a, b] = between.map((team) => team.slice(5)).sort();
    const height = size.height === MODE_SIZE[mode].height ? "" : ` (${size.height})`;
    if (provider === undefined) return [`${a} ${SIGNS[mode]} ${b}${height}`];
    const [from, to] = provider.slice(5) === a ? [a, b] : [b, a];
    return byPlatform.get(from!)?.includes(to!) ? [] : [`${from} > ${to}${height}`];
  });
  const served = [...byPlatform].map(([platform, lanes]) => `${platform} > ${lanes.join(" ")}`);
  const inside = doc.nodes.flatMap((outer) =>
    doc.nodes
      .filter((inner) => surrounds(rectOf(outer), rectOf(inner)))
      .map((inner) => `${inner.id.slice(5)} in ${outer.id.slice(5)}`),
  );
  return [...served, ...others.sort(), ...inside.sort()].join(", ");
}

/** what an answer made of a drawing: every interaction seated on its two teams, no team on another but around it */
function madeOf(from: string, { text, report }: Awaited<ReturnType<typeof TOPOLOGY.apply>>) {
  const doc = parsed(text);
  for (const [id, { seating }] of endsOf(doc)) assert.equal(seating, "seated", id);
  for (const [i, a] of doc.nodes.entries())
    for (const b of doc.nodes.slice(i + 1)) {
      const [one, other] = [rectOf(a), rectOf(b)];
      const isNested = surrounds(one, other) || surrounds(other, one);
      assert.ok(isNested || !new Rectangle(one).overlaps(other), `${a.id} lies on ${b.id}`);
    }
  const before = teamsAt(from);
  const teams = Object.fromEntries(
    Object.entries(teamsAt(text)).filter(([id, at]) => String(before[id]) !== String(at)),
  );
  const created = report.created.filter((line) => !/^\S+ team /.test(line));
  const lines = [...created, ...report.changed, ...report.notes, ...(report.format ?? [])];
  return { text, teams, reads: reads(text), lines };
}

/** the answer to a batch, which declares all that a host sees changed */
export async function batch(from: string, ops: Ops): Promise<Drawn & { readonly text: string }> {
  const answer = await TOPOLOGY.apply(from, ops);
  const declared = new Set(Object.values(answer.ids).flat());
  const undeclared = graphChanges(from, answer.text).filter((id) => !declared.has(id));
  assert.deepEqual(undeclared, []);
  return madeOf(from, answer);
}

/** one test for each drawing: what a redraw makes of it, which leaves who works with whom, and that a second one leaves alone */
export function redrawTests(
  cases: Readonly<Record<string, Pick<Drawn, "teams" | "lines"> & { readonly from: string }>>,
): void {
  for (const [name, { from, ...expected }] of Object.entries(cases))
    test(name, async () => {
      const answer = madeOf(from, await TOPOLOGY.layout(from, "redraw"));
      assert.deepEqual({ teams: answer.teams, lines: answer.lines }, expected);
      assert.equal(answer.reads, reads(from));
      assert.equal((await TOPOLOGY.layout(answer.text, "redraw")).unchanged, true);
    });
}

export interface BatchCase extends Drawn {
  readonly from: string;
  readonly ops: Ops;
}

/** one test for each case, by what it holds */
export function batchTests(cases: Readonly<Record<string, BatchCase>>): void {
  for (const [name, { from, ops, teams, reads, lines }] of Object.entries(cases))
    test(name, async () => {
      const answer = await batch(from, ops);
      assert.deepEqual({ ...answer, text: undefined }, { text: undefined, teams, reads, lines });
    });
}

export interface RefusalCase {
  readonly from: string;
  readonly ops: Ops;
  readonly message: string;
}

/** one test for each batch that is refused, by what it asks for */
export function refusalTests(cases: Readonly<Record<string, RefusalCase>>): void {
  for (const [name, { from, ops, message }] of Object.entries(cases))
    test(name, async () => {
      assert.equal((await TOPOLOGY.refusal(from, ops)).message, message);
    });
}

/** one test for each drawing that a redraw refuses, by the one interaction that it cannot seat */
export function redrawRefusalTests(
  cases: Readonly<Record<string, { readonly from: string; readonly unseated: string }>>,
): void {
  for (const [name, { from, unseated }] of Object.entries(cases))
    test(name, async () => {
      await assert.rejects(TOPOLOGY.layout(from, "redraw"), {
        message: `redraw cannot seat ${unseated} in the lanes it draws; tidy keeps the drawing instead`,
      });
    });
}
