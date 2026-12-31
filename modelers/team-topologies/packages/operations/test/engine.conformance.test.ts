/**
 * The kit's engine checks (@miragon/modeler-operations/conformance, K1 to K11, K13 to K15, K17 and
 * K18) on the Team Topology engine, run directly: directHost runs an engine without a host's gate,
 * and the reading is this package's own. The subject is the one designIQ measured its engine with
 * (engine-kit-team-topology-subject.ts), on the fixtures the copied tests share; it is written here
 * and not copied, since designIQ's takes the engine from designIQ's registry.
 */
import {
  CONFORMANCE,
  directHost,
  KIT_MAX_DOC_BYTES,
  KIT_WORDS,
  type KitReading,
  type KitSubject,
  type Ops,
} from "@miragon/modeler-operations/conformance";
import {
  ANNOTATION_FIELDS,
  DOCUMENT_FIELDS,
  FLOW_FIELDS,
  foreignFields,
  INTERACTION_FIELDS,
  type InteractionShape,
  TEAM_NODE_FIELDS,
  type TeamNode,
  type TextAnnotation,
  Topology,
} from "@miragon/team-topologies-schema-model";
import { expect, test } from "vitest";

import { teamTopologyEngine, TeamTopologyFindings, TeamTopologySource } from "../src/index.js";
import {
  AT_THE_BOUND,
  boxes,
  BROKEN,
  firstTeam,
  FIXTURES,
  GROUPING,
  LEAK,
  LONG_A,
  LONG_B,
  LONG_I,
  LONG_IDS,
  LONG_P,
  OUTLINE_LEAK,
  parsed,
  PATH,
  SAMPLE,
  SMALL,
  TAIL,
  TEMPLATE,
  TWINS,
  UNREADABLES,
  UPSIDE_DOWN,
  VERSION_1,
} from "./engine-team-topology-fixtures.js";
import { input } from "./engine-team-topology-inputs.js";
import { SIDES } from "./lane-batches.js";
import { withNote } from "./lane-fixtures.js";

/** a `set` of the first team's name, or none on a topology without a team */
const renamed = (text: string, name: (label: string) => string): Ops | undefined => {
  const first = firstTeam(text);
  return first && [{ op: "set", id: first.id, set: { name: name(first.label) } }];
};

/** the blocks in a row of the large topology: more columns than rows, so it reads as columns */
const PER_ROW = 400;

interface Block {
  readonly teams: readonly TeamNode[];
  readonly interactions: readonly InteractionShape[];
  readonly note: TextAnnotation;
}

/**
 * Two stream-aligned columns over a platform, an enabling team on their left and a
 * complicated-subsystem team on their right, four seated interactions and a note.
 */
const block = (index: number): Block => {
  const [row, column] = [Math.floor(index / PER_ROW), index % PER_ROW];
  const id = (name: string): string => `${name}_${row}_${column}`;
  const at = (x: number, y: number, width: number, height: number) => ({
    position: { x: column * 1600 + x, y: row * 700 + y },
    size: { width, height },
  });
  const stream = (name: string, label: string, x: number): TeamNode => ({
    id: id(name),
    type: "stream-aligned",
    label: `${label} ${row} ${column}`,
    description: `Owns ${label.toLowerCase()} end to end.`,
    ...at(x, 202, 240, 96),
  });
  const team = (name: string, type: TeamNode["type"], label: string, place: object): TeamNode =>
    ({ id: id(name), type, label: `${label} ${row} ${column}`, ...place }) as TeamNode;
  return {
    teams: [
      stream("team_d", "Discovery", 240),
      stream("team_c", "Checkout", 560),
      team("team_f", "complicated-subsystem", "Fraud", at(860, 175, 170, 150)),
      team("team_p", "platform", "Platform", at(240, 352, 560, 110)),
      team("team_t", "enabling", "Testing", at(60, 150, 120, 200)),
    ],
    interactions: [
      { id: id("int_cf"), mode: "collaboration", ...at(774, 214, 112, 72) },
      { id: id("int_pc"), mode: "x-as-a-service", ...at(636, 286, 88, 78) },
      { id: id("int_pd"), mode: "x-as-a-service", ...at(316, 286, 88, 78) },
      { id: id("int_td"), mode: "facilitating", ...at(168, 208, 84, 84) },
    ],
    note: {
      id: id("ann"),
      text: "Collaboration until the rules are stable",
      ...at(830, 350, 200, 64),
      attachedTo: id("int_cf"),
    },
  };
};

/** as many as make about 95 % of the size cap */
const large = (build: (count: number) => string): string => {
  const SAMPLED = 600;
  const perBlock = Buffer.byteLength(build(SAMPLED), "utf8") / SAMPLED;
  return build(Math.floor((KIT_MAX_DOC_BYTES * 0.95) / perBlock));
};

/** Rows of 400 blocks; the last block of the first row has room on its right. */
const largeTopology = (count: number): string => {
  const blocks = Array.from({ length: count }, (_, index) => block(index));
  return Topology.of({
    version: 3,
    title: "Large",
    nodes: blocks.flatMap(({ teams }) => teams),
    interactions: blocks.flatMap(({ interactions }) => interactions),
    flows: [],
    annotations: blocks.map(({ note }) => note),
  }).text();
};

/**
 * One stack of lanes, each of which works with the next, over a platform; every other one has an
 * enabling team on its left, and between these stand teams that work with nobody.
 */
const largeStack = (count: number): string => {
  const lanes = Array.from({ length: count }, (_, i) => {
    const y = 126 * i - 990_000;
    const at = (x: number, top: number, width: number, height: number) => ({
      position: { x, y: y + top },
      size: { width, height },
    });
    return {
      teams: [
        { id: `team_l${i}`, type: "stream-aligned", label: `Lane ${i}`, ...at(220, 0, 600, 96) },
        { id: `team_e${i}`, type: "enabling", label: `Helper ${i}`, ...at(40, -12, 120, 120) },
      ] satisfies TeamNode[],
      interactions: [
        ...(i % 2 === 0
          ? [{ id: `int_e${i}`, mode: "facilitating" as const, ...at(148, 6, 84, 84) }]
          : []),
        i < count - 1
          ? { id: `int_l${i}`, mode: "collaboration" as const, ...at(464, 75, 112, 72) }
          : { id: "int_p", mode: "x-as-a-service" as const, ...at(476, 84, 88, 78) },
      ],
      platform: { id: "team_p", type: "platform", label: "Platform", ...at(220, 150, 600, 110) },
    };
  });
  return Topology.of({
    version: 3,
    title: "Stack",
    nodes: [...lanes.flatMap(({ teams }) => teams), lanes.at(-1)!.platform as TeamNode],
    interactions: lanes.flatMap(({ interactions }) => interactions),
    flows: [],
    annotations: [],
  }).text();
};

const subject: KitSubject = {
  engine: teamTopologyEngine,
  path: PATH,
  fixtures: [...FIXTURES, { name: "lanes", text: withNote(SIDES, [880, 450]), canonical: true }],
  noop: (text) => renamed(text, (label) => label),
  rename: (text) => renamed(text, (label) => `${label} renamed`),
  boxes,
  canaried: [
    {
      name: "outline-leak",
      text: OUTLINE_LEAK,
      canaries: LEAK,
      batches: [
        [{ op: "set", id: "ann_1", set: { text: "A renamed note" } }],
        [{ op: "remove", ids: ["team_a"] }],
        [{ op: "add", kind: "annotation", text: "On the flow", on: "flow_1" }],
        [{ op: "move", ids: ["ann_1"], below: "team_b" }],
      ],
    },
    {
      name: "long ids",
      text: LONG_IDS,
      canaries: TAIL,
      batches: [
        [{ op: "set", id: LONG_I, set: { label: "API" } }],
        [{ op: "connect", mode: "collaboration", between: [LONG_A, LONG_B] }],
        [{ op: "connect", mode: "x-as-a-service", provider: LONG_P, consumer: LONG_A }],
        [{ op: "connect", mode: "x-as-a-service", provider: LONG_P, consumer: LONG_B }],
        [{ op: "add", kind: "annotation", text: "A note", on: LONG_I, as: "$note" }],
        [{ op: "retype", id: LONG_B, kind: "platform" }],
        [{ op: "move", ids: [LONG_A], below: LONG_P }],
        [{ op: "remove", ids: [LONG_P] }],
        [{ op: "set", id: "B", set: { name: "B2" } }],
        [{ op: "set", id: LONG_A.slice(0, -1), set: { name: "x" } }],
      ],
    },
  ],
  batch: (text, n) => {
    const first = firstTeam(text);
    return Array.from({ length: n }, (_, i) =>
      i === 0 && first
        ? { op: "set", id: first.id, set: { name: `Kit ${i}` } }
        : { op: "add", kind: "stream-aligned", name: `Kit ${i}` },
    );
  },
  unreadable: UNREADABLES,
  // a new column and the service it takes from the platform beside it, which widens; the bound is
  // designIQ's, and the kit gives a slow runner (Windows) more
  large: {
    text: () => large(largeTopology),
    ops: [
      { op: "add", kind: "stream-aligned", name: "Payments", as: "$payments" },
      {
        op: "connect",
        mode: "x-as-a-service",
        provider: `team_p_0_${PER_ROW - 1}`,
        consumer: "$payments",
      },
    ],
    boundMs: 6_000,
  },
  provoke: {
    usage: { on: SMALL, ops: [{ op: "add", kind: "enabling", name: "Placed", x: 10 }] },
    "not-found": { on: SMALL, ops: [{ op: "set", id: "team_nowhere", set: { name: "x" } }] },
    ambiguous: { on: TWINS, ops: [{ op: "set", id: "Checkout", set: { description: "Pays" } }] },
    exists: { on: SMALL, ops: [{ op: "add", kind: "enabling", name: "Orders", id: "team_a" }] },
    "not-facing": {
      on: SAMPLE,
      ops: [
        {
          op: "connect",
          mode: "x-as-a-service",
          provider: "team_platform",
          consumer: "team_fraud",
        },
      ],
    },
    "pair-exists": {
      on: SAMPLE,
      ops: [{ op: "connect", mode: "collaboration", between: ["team_checkout", "team_fraud"] }],
    },
    direction: {
      on: UPSIDE_DOWN,
      ops: [{ op: "set", id: "int_orders_platform", set: { mode: "x-as-a-service" } }],
    },
    "pair-broken": {
      on: SAMPLE,
      ops: [{ op: "move", ids: ["int_checkout_fraud"], below: "team_platform" }],
    },
    grouping: {
      on: GROUPING,
      ops: [{ op: "move", ids: ["grp_platform"], rightOf: "team_pricing" }],
    },
    "no-room": {
      on: AT_THE_BOUND,
      ops: [{ op: "add", kind: "enabling", name: "Squeezed", rightOf: "team_edge" }],
    },
    "would-drop": { on: VERSION_1, ops: [{ op: "title", name: "x" }] },
    parse: { on: BROKEN, ops: [{ op: "title", name: "x" }] },
  },
};

/**
 * What a host compares of an element: its kind and name, and of an interaction its mode and the two
 * teams it connects, since the file names no ends and the graph has no edge.
 */
const signatures = (text: string): ReadonlyMap<string, string> => {
  const { nodes } = new TeamTopologySource(text).graph();
  return new Map(
    nodes.map(({ id, type, name, extra }) => [
      id,
      JSON.stringify([type, name, extra?.mode, extra?.between]),
    ]),
  );
};

const reading: KitReading = {
  template: () => TEMPLATE,
  graphIds: (_subject, text) => new Set(signatures(text).keys()),
  graphChanges: (_subject, before, after) => {
    const was = signatures(before);
    const is = signatures(after);
    return new Set([...was.keys(), ...is.keys()].filter((id) => was.get(id) !== is.get(id)));
  },
  errors: (_subject, text) =>
    new TeamTopologyFindings(text).all().filter(({ severity }) => severity === "ERROR").length,
  catalogNames: () => ({
    noun: "Team Topology",
    refusalPrefix: `${teamTopologyEngine.notation}-edit`,
  }),
  jsonDocument: () => true,
};

test("the kit has the engine checks this file binds, so none is dropped without a word", () => {
  expect(Object.keys(CONFORMANCE)).toHaveLength(16);
});

for (const [name, check] of Object.entries(CONFORMANCE)) {
  test(`${name} holds for the Team Topology engine`, () => check(subject, directHost(reading)));
}

// all of the stack goes down for a new lane above it, and the teams that work with nobody out of the way;
// alone this takes 1.5 s, beside the other test files twice as long
test("K13 holds for a stack of lanes that hang together", async () => {
  const ops: Ops = [
    { op: "add", kind: "stream-aligned", name: "First", as: "$first", above: "team_l0" },
    { op: "connect", mode: "collaboration", between: ["$first", "team_l0"] },
  ];
  const stack = { ...subject.large, text: () => large(largeStack), ops };
  await CONFORMANCE.K13!({ ...subject, large: stack }, directHost(reading));
});

/** the fields of a text the format does not know, by what carries them */
const foreignIn = (text: string): object => {
  const { nodes, interactions, flows, annotations, ...document } = parsed(text);
  const byId = (elements: readonly { readonly id: string }[], known: readonly string[]) =>
    Object.fromEntries(elements.map((element) => [element.id, foreignFields(element, known)]));
  return {
    document: foreignFields(document, DOCUMENT_FIELDS),
    nodes: byId(nodes, TEAM_NODE_FIELDS),
    interactions: byId(interactions, INTERACTION_FIELDS),
    flows: byId(flows, FLOW_FIELDS),
    annotations: byId(annotations, ANNOTATION_FIELDS),
  };
};

// K11 looks at which keys are left after one operation, not at their values nor at the layouts
test("an operation and every layout mode keep the fields the format does not know, values included", async () => {
  const known = parsed(input("online-shop.foreign.tt"));
  const marked = <T extends { readonly id: string }>(elements: readonly T[]) =>
    elements.map((element) => ({ ...element, "x-note": { of: element.id } }));
  // the fixture carries foreign fields on a team and a note alone: here every element has one
  const text = Topology.of({
    ...known,
    nodes: marked(known.nodes),
    interactions: marked(known.interactions),
    flows: marked(known.flows),
    annotations: marked(known.annotations),
  }).text();
  const context = { path: PATH, words: KIT_WORDS };
  const before = foreignIn(text);
  const { text: titled } = await teamTopologyEngine.apply(
    text,
    [{ op: "title", name: "Kit title" }],
    context,
  );
  expect(foreignIn(titled), "title").toEqual(before);
  for (const mode of teamTopologyEngine.layoutModes) {
    const { text: laidOut } = await teamTopologyEngine.layout(text, mode, context);
    expect(foreignIn(laidOut), mode).toEqual(before);
  }
  expect(JSON.stringify(before)).toContain("x-vendor");
  const elements = [known.nodes, known.interactions, known.flows, known.annotations].flat();
  expect(JSON.stringify(before).match(/"x-note"/g)).toHaveLength(elements.length);
});
