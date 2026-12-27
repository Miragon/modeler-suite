/**
 * The kit's engine checks (@miragon/modeler-operations/conformance, K1 to K11, K13 to K15, K17 and
 * K18) on the Context Map engine, run directly: directHost runs an engine without a host's gate,
 * and the reading is this package's own. The subject is the one designIQ measured its engine with
 * (engine-kit-context-map-subject.ts), on the fixtures the copied tests share; it is written here
 * and not copied, since designIQ's takes the engine from designIQ's registry.
 */
import {
  type Box,
  CONFORMANCE,
  directHost,
  type KitReading,
  type KitSubject,
} from "@miragon/modeler-operations/conformance";
import { expect, test } from "vitest";

import { contextMapEngine, ContextMapFindings, ContextMapSource } from "../src/index.js";
import {
  BROKEN,
  BROKEN_AT_X,
  BROKEN_CONFERENCE,
  CONFERENCE,
  firstContext,
  FIXTURES,
  LARGE_OPS,
  largeMap,
  LEAK,
  LONG_IDS,
  OUTLINE_LEAK,
  parsed,
  PATH,
  SMALL,
  TAIL,
  TEMPLATE,
  TWINS,
  UNREADABLE,
  WALLED,
} from "./engine-context-map-fixtures.js";

const boxes = (text: string): Box[] =>
  parsed(text).contexts.map(({ id, position, size }) => ({
    id,
    layer: "context",
    ...position,
    ...size,
  }));

/** a `set` of the first context's name, or none on an empty map */
const renamed = (text: string, name: (label: string) => string) => {
  const first = firstContext(text);
  return first && [{ op: "set", id: first.id, set: { name: name(first.label) } }];
};

const subject: KitSubject = {
  engine: contextMapEngine,
  path: PATH,
  fixtures: FIXTURES,
  noop: (text) => renamed(text, (label) => label),
  rename: (text) => renamed(text, (label) => `${label} renamed`),
  boxes,
  canaried: [
    { name: "outline-leak", text: OUTLINE_LEAK, canaries: LEAK },
    { name: "long ids", text: LONG_IDS, canaries: TAIL },
  ],
  batch: (text, n) => {
    const first = firstContext(text);
    return Array.from({ length: n }, (_, i) =>
      i === 0 && first
        ? { op: "set", id: first.id, set: { name: `Kit ${i}` } }
        : { op: "add", kind: "generic", name: `Kit ${i}` },
    );
  },
  unreadable: [
    { name: "broken", text: BROKEN, canary: UNREADABLE },
    { name: "conference broken at a coordinate", text: BROKEN_CONFERENCE, canary: BROKEN_AT_X },
  ],
  // the bound designIQ measured on CI; the kit gives a slow runner (Windows) more
  large: { text: largeMap, ops: LARGE_OPS, boundMs: 2_000 },
  provoke: {
    usage: { on: SMALL, ops: [{ op: "add", kind: "core", name: "Placed", x: 10 }] },
    "not-found": { on: SMALL, ops: [{ op: "set", id: "ctx_nowhere", set: { name: "x" } }] },
    ambiguous: { on: TWINS, ops: [{ op: "set", id: "Orders", set: { team: "Checkout" } }] },
    exists: { on: SMALL, ops: [{ op: "add", kind: "core", name: "Orders", id: "ctx_orders" }] },
    rule: {
      on: CONFERENCE,
      ops: [
        {
          op: "connect",
          pattern: "upstream-downstream",
          upstream: "ctx_cfp",
          downstream: "ctx_submission",
        },
      ],
    },
    "no-room": {
      on: WALLED,
      ops: [{ op: "add", kind: "generic", name: "Squeezed", rightOf: "ctx_a" }],
    },
    parse: { on: BROKEN, ops: [{ op: "title", name: "x" }] },
  },
};

/** what a host compares of an element: a context's kind and name, a relationship's too and its ends */
const signatures = (text: string): ReadonlyMap<string, string> => {
  const { nodes, edges } = new ContextMapSource(text).graph();
  return new Map([
    ...nodes.map(({ id, type, name }) => [id, JSON.stringify([type, name])] as const),
    ...edges.map(
      ({ id, kind, name, from, to }) => [id, JSON.stringify([kind, name, from, to])] as const,
    ),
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
    new ContextMapFindings(text).all().filter(({ severity }) => severity === "ERROR").length,
  catalogNames: () => ({
    noun: "Context Map",
    refusalPrefix: `${contextMapEngine.notation}-edit`,
  }),
  jsonDocument: () => true,
};

test("the kit has the engine checks this file binds, so none is dropped without a word", () => {
  expect(Object.keys(CONFORMANCE)).toHaveLength(16);
});

for (const [name, check] of Object.entries(CONFORMANCE)) {
  test(`${name} holds for the Context Map engine`, () => check(subject, directHost(reading)));
}
