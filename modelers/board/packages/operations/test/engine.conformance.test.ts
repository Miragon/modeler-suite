/**
 * The kit's engine checks (@miragon/modeler-operations/conformance, K1 to K11, K13 to K15, K17 and
 * K18) on the Board engine, run directly: directHost runs an engine without a host's gate, and the
 * reading is this package's own. The subject is the one designIQ measured its engine with
 * (engine-kit-board-subject.ts), on the fixtures the copied tests share; it is written here and not
 * copied, since designIQ's takes the engine from designIQ's registry.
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
import { expect, test } from "vitest";

import { BoardFindings, BoardSource } from "../src/index.js";
import {
  board,
  boxes,
  BROKEN,
  elementsOf,
  engine,
  FILES,
  FIXTURES,
  FOREIGN_NAME,
  FOREIGN_NAME_BATCHES,
  FOREIGN_NAMES,
  GROUPED_TAIL,
  LEAK,
  LONG_GROUPED,
  LONG_GROUPED_BATCHES,
  LONG_IDS,
  NESTED,
  note,
  OUTLINE_LEAK,
  PATH,
  REFS,
  SMALL,
  snapshot,
  TAIL,
  TEMPLATE,
  TWINS,
  UNREADABLES,
  WALLED,
} from "./engine-board-fixtures.js";

/** the first group of a text by id, else its first note: an element with a name to set */
function named(text: string): { id: string; key: "name" | "text"; value: string } | undefined {
  const elements = Object.entries(elementsOf(text)).sort(([a], [b]) => (a < b ? -1 : 1));
  for (const [type, key] of [
    ["group", "name"],
    ["text", "text"],
  ] as const) {
    for (const [id, attrs] of elements) {
      if (attrs.kind === "node" && attrs.type === type && typeof attrs.text === "string") {
        return { id, key, value: attrs.text };
      }
    }
  }
  return undefined;
}

/** a `set` of that element's name, or none on a board without one */
const renamed = (text: string, name: (value: string) => string): Ops | undefined => {
  const first = named(text);
  return first && [{ op: "set", id: first.id, set: { [first.key]: name(first.value) } }];
};

/**
 * A board of notes in a grid of 200 a row, 95 % of the size cap: every note's line is of one length,
 * so the count is exact.
 */
const largeBoard = (): string => {
  const id = (i: number): string => String(i).padStart(8, "0");
  const notes = (n: number): string =>
    board(
      Object.fromEntries(
        Array.from({ length: n }, (_, i) => [
          `n_${id(i)}`,
          note(
            100_000 + (i % 200) * 360,
            100_000 + Math.floor(i / 200) * 240,
            `Note ${id(i)} of the large board.`,
            { z: "a" },
          ),
        ]),
      ),
    );
  const line = notes(2).length - notes(1).length;
  return notes(Math.floor((KIT_MAX_DOC_BYTES * 0.95 - notes(0).length) / line));
};

const subject: KitSubject = {
  engine,
  path: PATH,
  fixtures: FIXTURES,
  refs: REFS,
  noop: (text) => renamed(text, (value) => value),
  rename: (text) => renamed(text, (value) => `${value} renamed`),
  boxes,
  canaried: [
    { name: "outline-leak", text: OUTLINE_LEAK, canaries: LEAK },
    { name: "long ids", text: LONG_IDS, canaries: TAIL },
    {
      name: "long ids in a group",
      text: LONG_GROUPED,
      canaries: GROUPED_TAIL,
      batches: LONG_GROUPED_BATCHES,
    },
    {
      name: "foreign names",
      text: FOREIGN_NAMES,
      canaries: FOREIGN_NAME,
      batches: FOREIGN_NAME_BATCHES,
    },
  ],
  batch: (text, n) => {
    const first = named(text);
    return Array.from({ length: n }, (_, i) =>
      i === 0 && first
        ? { op: "set", id: first.id, set: { [first.key]: `Kit ${i}` } }
        : { op: "add", kind: "note", text: `Kit ${i}` },
    );
  },
  unreadable: UNREADABLES,
  large: {
    text: largeBoard,
    ops: [
      { op: "add", kind: "note", text: "Large", as: "$large" },
      { op: "connect", source: "n_00000000", target: "$large", label: "feeds" },
    ],
  },
  provoke: {
    usage: { on: SMALL, ops: [{ op: "add", kind: "note", text: "Placed", x: 10 }] },
    "not-found": { on: SMALL, ops: [{ op: "set", id: "n_nowhere", set: { text: "x" } }] },
    ambiguous: { on: TWINS, ops: [{ op: "set", id: "Ask finance", set: { color: "green" } }] },
    exists: { on: SMALL, ops: [{ op: "add", kind: "note", text: "Again", id: "n_a" }] },
    "not-a-model": {
      on: SMALL,
      ops: [{ op: "add", kind: "model", file: "processes/order-to-csh.bpmn" }],
    },
    "nested-board": {
      on: SMALL,
      ops: [{ op: "add", kind: "model", file: "processes/overview.board" }],
    },
    "cannot-show": { on: SMALL, ops: [{ op: "add", kind: "model", file: "processes/guide.md" }] },
    "group-cycle": { on: NESTED, ops: [{ op: "move", ids: ["n_outer"], in: "n_inner" }] },
    unsupported: { on: SMALL, ops: [{ op: "add", kind: "image", file: "images/landscape.png" }] },
    "no-room": {
      on: WALLED,
      ops: [{ op: "add", kind: "note", text: "Squeezed", rightOf: "n_a" }],
    },
    parse: { on: BROKEN, ops: [{ op: "title", name: "x" }] },
  },
};

/** what a host compares of an element: a node's type and name, an arrow's kind, label and ends */
const signatures = (text: string): ReadonlyMap<string, string> => {
  const { nodes, edges } = new BoardSource(text, FILES).graph();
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
    new BoardFindings(text, FILES).all().filter(({ severity }) => severity === "ERROR").length,
  catalogNames: () => ({ noun: "Board", refusalPrefix: `${engine.notation}-edit` }),
  // a .board is a JSON value per line, no JSON document: K11 compares no foreign field of it, the
  // last test of this file does
  jsonDocument: () => false,
};

test("the kit has the engine checks this file binds, so none is dropped without a word", () => {
  expect(Object.keys(CONFORMANCE)).toHaveLength(16);
});

for (const [name, check] of Object.entries(CONFORMANCE)) {
  test(`${name} holds for the Board engine`, () => check(subject, directHost(reading)));
}

test("a change keeps the keys, the kinds of element and the board's fields the engine does not know", async () => {
  const { text } = await engine.apply(
    OUTLINE_LEAK,
    [
      { op: "title", name: "Kit title" },
      { op: "set", id: "n_note", set: { text: "Kit note" } },
      { op: "set", id: "e_1", set: { label: "kit" } },
    ],
    { path: PATH, refs: REFS, words: KIT_WORDS },
  );
  const before = elementsOf(OUTLINE_LEAK);
  expect(elementsOf(text)).toEqual({
    ...before,
    n_note: { ...before.n_note, text: "Kit note" },
    e_1: { ...before.e_1, label: "kit" },
  });
  expect(snapshot(text).meta).toEqual({ ...snapshot(OUTLINE_LEAK).meta, title: "Kit title" });
});
