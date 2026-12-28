/**
 * The kit's engine checks (@miragon/modeler-operations/conformance, K1 to K11, K13 to K15, K17 and
 * K18) on the Value Chain engine, run directly: directHost runs an engine without a host's gate,
 * and the reading is this package's own. The subject is the one designIQ measured its engine with
 * (engine-kit-value-chain-subject.ts), on the fixtures the copied tests share; it is written here
 * and not copied, since designIQ's takes the subject type of designIQ's own kit.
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
  type ChainConnection,
  connectionExtensions,
  type DiagramElement,
  documentExtensions,
  elementExtensions,
  metaExtensions,
} from "@miragon/value-chain-schema-model";
import { expect, test } from "vitest";

import { valueChainEngine, ValueChainFindings, ValueChainSource } from "../src/index.js";
import {
  AT_THE_BOUND,
  boxes,
  BROKEN,
  chain,
  CHAIN,
  conn,
  doc,
  FIXTURES,
  KIN_TAIL,
  largeId,
  LEAK,
  LONG_A,
  LONG_B,
  LONG_IDS,
  LONG_KID,
  LONG_KIN,
  LONG_ORG,
  LONG_PARENT,
  org,
  OUTLINE_LEAK,
  PATH,
  PORTER,
  SMALL,
  step,
  TAIL,
  TEMPLATE,
  TWINS,
  UNREADABLES,
} from "./engine-value-chain-fixtures.js";
import { input } from "./engine-value-chain-inputs.js";

/** the first step of a text, by id */
const firstStep = (text: string): DiagramElement | undefined =>
  doc(text)
    .elements.filter(({ elementType }) => elementType === "step")
    .sort((a, b) => (a.id < b.id ? -1 : 1))[0];

/** a `set` of the first step's name, or none on a chain without a step */
const renamed = (text: string, name: (value: string) => string): Ops | undefined => {
  const first = firstStep(text);
  return first && [{ op: "set", id: first.id, set: { name: name(first.name) } }];
};

const PER_ROW = 40;

/**
 * Rows of 40 steps in sequence, every third with a sub-step and the sub-step's org unit, about 93 %
 * of the size cap: what an operation on a large chain pushes, splices anew and routes.
 */
const largeChain = (): string => {
  const build = (n: number): string => {
    const elements: DiagramElement[] = [];
    const connections: ChainConnection[] = [];
    for (let i = 0; i < n; i++) {
      const x = 40 + (i % PER_ROW) * 220;
      const y = 40 + Math.floor(i / PER_ROW) * 400;
      elements.push({ ...step(largeId("step", i), x, y), name: `Step ${i} of the large chain` });
      if (i % PER_ROW > 0) {
        connections.push(
          conn(`seq-${i}`, "sequence", largeId("step", i - 1), largeId("step", i), [
            { x: x - 60, y: y + 30 },
            { x: x + 30, y: y + 30 },
          ]),
        );
      }
      if (i % 3 !== 0) continue;
      elements.push(step(largeId("sub", i), x, y + 120), org(largeId("org", i), x + 15, y + 240));
      connections.push(
        conn(`hier-${i}`, "hierarchy", largeId("step", i), largeId("sub", i), [
          { x: x + 80, y: y + 60 },
          { x: x + 80, y: y + 120 },
        ]),
        conn(`assign-${i}`, "assignment", largeId("sub", i), largeId("org", i), [
          { x: x + 80, y: y + 180 },
          { x: x + 80, y: y + 240 },
        ]),
      );
    }
    return chain(elements, connections, "Large");
  };
  const SAMPLE = 600;
  const perStep = Buffer.byteLength(build(SAMPLE), "utf8") / SAMPLE;
  return build(Math.floor((KIT_MAX_DOC_BYTES * 0.93) / perStep));
};

/**
 * K17: a step right after Service, out of the chain. A move after Service splices it in where it
 * stands.
 */
const unchained = async (): Promise<string> => {
  const added = await CHAIN.apply(PORTER, [
    { op: "add", kind: "step", name: "X", after: "step-service" },
  ]);
  return (await CHAIN.apply(added.text, [{ op: "remove", ids: ["seq-service-x"] }])).text;
};

const subject: KitSubject = {
  engine: valueChainEngine,
  path: PATH,
  fixtures: FIXTURES,
  noop: (text) => renamed(text, (value) => value),
  rename: (text) => renamed(text, (value) => `${value} renamed`),
  boxes,
  canaried: [
    {
      name: "outline-leak",
      text: OUTLINE_LEAK,
      canaries: LEAK,
      batches: [
        [{ op: "set", id: "step-a", set: { color: "#335DE5" }, unset: ["link"] }],
        [{ op: "add", kind: "step", name: "Ship", after: "step-a" }],
        [{ op: "remove", ids: ["step-a"], bridge: true }],
      ],
    },
    {
      name: "long ids",
      text: LONG_IDS,
      canaries: TAIL,
      batches: [
        [{ op: "add", kind: "step", name: "Next", after: LONG_A }],
        [{ op: "add", kind: "step", name: "Before", before: LONG_B }],
        [{ op: "connect", source: LONG_A, target: LONG_B }],
        [{ op: "connect", source: LONG_A, target: LONG_ORG, type: "hierarchy" }],
        [{ op: "connect", source: LONG_B, target: LONG_A, type: "hierarchy" }],
        [{ op: "remove", ids: [LONG_A], bridge: true }],
        [{ op: "move", ids: [LONG_B], under: LONG_A }],
        [{ op: "retype", id: LONG_ORG, kind: "step" }],
      ],
    },
    {
      name: "long ids under a parent",
      text: LONG_KIN,
      canaries: KIN_TAIL,
      batches: [
        [{ op: "remove", ids: ["step-parent"] }],
        [{ op: "remove", ids: ["step-parent"], bridge: true }],
        [{ op: "remove", ids: [LONG_PARENT] }],
        [{ op: "move", ids: ["step-parent"], under: LONG_KID }],
      ],
    },
  ],
  batch: (text, n) => {
    const first = firstStep(text);
    return Array.from({ length: n }, (_, i) =>
      i === 0 && first
        ? { op: "set", id: first.id, set: { name: `Kit ${i}` } }
        : { op: "add", kind: "step", name: `Kit ${i}` },
    );
  },
  unreadable: UNREADABLES,
  // a step spliced in after the first pushes nearly every element right and routes their
  // connections; the bound is designIQ's, and the kit gives a slow runner (Windows) more
  large: {
    text: largeChain,
    ops: [{ op: "add", kind: "step", name: "Large", after: largeId("step", 0) }],
    boundMs: 4_000,
  },
  provoke: {
    usage: { on: SMALL, ops: [{ op: "add", kind: "step", name: "Placed", x: 10 }] },
    "not-found": { on: SMALL, ops: [{ op: "set", id: "step-nowhere", set: { name: "x" } }] },
    ambiguous: { on: TWINS, ops: [{ op: "set", id: "Orders", set: { name: "y" } }] },
    exists: {
      on: PORTER,
      ops: [{ op: "add", kind: "step", name: "Inbound", id: "step-inbound" }],
    },
    "not-allowed": {
      on: PORTER,
      ops: [{ op: "connect", source: "step-inbound", target: "step-operations" }],
    },
    cycle: {
      on: PORTER,
      ops: [
        { op: "connect", source: "step-assembly", target: "step-operations", type: "hierarchy" },
      ],
    },
    "has-sub-steps": { on: PORTER, ops: [{ op: "remove", ids: ["step-operations"] }] },
    kind: { on: PORTER, ops: [{ op: "retype", id: "step-inbound", kind: "orgUnit" }] },
    "no-room": {
      on: AT_THE_BOUND,
      ops: [{ op: "add", kind: "step", name: "Past", after: "step-edge" }],
    },
    parse: { on: BROKEN, ops: [{ op: "title", name: "x" }] },
  },
  moves: [
    {
      name: "a step out of its chain",
      text: await unchained(),
      batches: [[{ op: "move", ids: ["step-x"], after: "step-service" }]],
    },
  ],
};

/** what a host compares of an element: its kind and name, a connection's type and its ends */
const signatures = (text: string): ReadonlyMap<string, string> => {
  const { nodes, edges } = new ValueChainSource(text).graph();
  return new Map([
    ...nodes.map(({ id, type, name }) => [id, JSON.stringify([type, name])] as const),
    ...edges.map(({ id, kind, from, to }) => [id, JSON.stringify([kind, from, to])] as const),
  ]);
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
    new ValueChainFindings(text).all().filter(({ severity }) => severity === "ERROR").length,
  catalogNames: () => ({
    noun: "Value Chain",
    refusalPrefix: `${valueChainEngine.notation}-edit`,
  }),
  jsonDocument: () => true,
};

test("the kit has the engine checks this file binds, so none is dropped without a word", () => {
  expect(Object.keys(CONFORMANCE)).toHaveLength(16);
});

for (const [name, check] of Object.entries(CONFORMANCE)) {
  test(`${name} holds for the Value Chain engine`, () => check(subject, directHost(reading)));
}

/** the fields of a text the format does not know, by what carries them */
const foreignFields = (text: string): object => {
  const chain = doc(text);
  return {
    document: documentExtensions(chain),
    meta: metaExtensions(chain.meta),
    elements: Object.fromEntries(chain.elements.map((e) => [e.id, elementExtensions(e)])),
    connections: Object.fromEntries(chain.connections.map((c) => [c.id, connectionExtensions(c)])),
  };
};

// K11 looks at which keys are left after one operation, not at their values nor at the layouts
test("an operation and every layout mode keep the fields the format does not know, values included", async () => {
  const text = input("order-to-cash.foreign.vc.json");
  const context = { path: PATH, words: KIT_WORDS };
  const before = foreignFields(text);
  const { text: titled } = await valueChainEngine.apply(
    text,
    [{ op: "title", name: "Kit title" }],
    context,
  );
  expect(foreignFields(titled), "title").toEqual(before);
  for (const mode of valueChainEngine.layoutModes) {
    const { text: laidOut } = await valueChainEngine.layout(text, mode, context);
    expect(foreignFields(laidOut), mode).toEqual(before);
  }
  expect(JSON.stringify(before)).toContain("x-vendor");
});
