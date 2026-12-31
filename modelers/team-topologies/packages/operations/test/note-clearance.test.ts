/**
 * The notes of a lane drawing that a batch would leave lying on something they did not lie on
 * before (src/engine/note-clearance.ts): each goes off it, or a line names both.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import type { Ops } from "@miragon/modeler-operations/conformance";

import { add, batch, help, remove, THREE, use } from "./lane-batches.js";
import {
  drawn,
  L1,
  LANES,
  noted,
  notesAt,
  P,
  type Rect,
  SERVES,
  withFlow,
} from "./lane-fixtures.js";

type Notes = Parameters<typeof noted>[1];

/** where the notes stand after a batch, and the lines about them */
const after = async (from: string, notes: Notes, ops: Ops) => {
  const { text, lines } = await batch(noted(from, notes), ops);
  return { at: notesAt(text), lines: lines.filter((line) => line.includes("ann_")) };
};

const GONE = [remove("team_l2")];
/** level with the first two lanes, and with the third */
const LONG: Rect = [860, 150, 160, 200];
const LOW: Rect = [860, 402, 160, 200];

test("a note that comes to lie on another one goes off it, on something or not", async () => {
  const apart = {
    at: { a: [1060, 150], b: [860, 276] },
    lines: ["moved ann_b with team_l3", "moved ann_a right, off its overlap with ann_b"],
  };
  assert.deepEqual(await after(THREE, { a: [LONG], b: [LOW] }, GONE), apart);
  assert.deepEqual(await after(THREE, { a: [LONG, "team_l1"], b: [LOW] }, GONE), apart);
  assert.deepEqual(await after(THREE, { a: [LONG, "team_l1"], b: [LOW, "team_l3"] }, GONE), apart);
});

test("a note goes round what the batch places beside the lanes", async () => {
  const more = [...GONE, add("s", { rightOf: "team_l1" })];
  const { at, lines } = await after(THREE, { a: [LONG], b: [LOW] }, more);
  assert.deepEqual(at, { a: [1290, 150], b: [860, 276] });
  assert.deepEqual(lines, [
    "moved ann_b with team_l3",
    "moved ann_a right, off its overlap with ann_b",
  ]);
});

test("notes that a person drew on each other stay so", async () => {
  const on: Rect = [900, 300, 160, 222];
  assert.deepEqual(await after(THREE, { a: [LONG], b: [on] }, GONE), {
    at: { a: [860, 150], b: [900, 174] },
    lines: ["moved ann_b with team_l3"],
  });
});

test("a note beside a lane goes right, where it still stands beside it, any other the shortest way", async () => {
  const from = drawn({ ...LANES, p: P, s: [880, 280, 170, 100] }, { p: SERVES });
  assert.deepEqual(await after(from, { n: [[900, 420, 100, 34]] }, GONE), {
    at: { n: [1090, 294] },
    lines: ["moved ann_n right, off its overlap with team_s"],
  });
  assert.deepEqual(await after(from, { n: [[900, 420, 100, 34], "team_l3"] }, GONE), {
    at: { n: [900, 206] },
    lines: ["moved ann_n up, off its overlap with team_s"],
  });
  // on a helper it goes left, away from the lanes
  const helped = drawn(
    { l1: L1, p: [220, 300, 600, 110], e: [40, 138, 120, 120] },
    { p: ["x-as-a-service", 520, 273] },
  );
  assert.deepEqual(await after(helped, { n: [[40, 282, 200, 64], "team_e"] }, [add("l2")]), {
    at: { n: [-200, 282] },
    lines: ["moved ann_n left, off its overlap with team_l2"],
  });
});

test("a note that the way off brings back to where it stood says nothing", async () => {
  const from = drawn({ ...LANES, p: P, s: [880, 200, 170, 180] }, { p: SERVES });
  assert.deepEqual(await after(from, { n: [[900, 420, 100, 34], "team_l3"] }, GONE), {
    at: { n: [900, 420] },
    lines: [],
  });
});

test("a line names the note of an area without lanes and the team that needs its place", async () => {
  const ops = [remove("team_l3"), add("s"), use("s", "l2")];
  assert.deepEqual(await after(THREE, { a: [[844, 402, 160, 96]] }, ops), {
    at: { a: [844, 402] },
    lines: [
      "ann_a and team_s overlap now, which they did not before",
      "ann_a names an area without lanes now",
    ],
  });
});

test("a line names a team that comes to stand on a flow of change, on one drawn behind the teams a new one beside the lanes", async () => {
  // a helper for lanes of two groups stands across the start of the lower one's arrow
  const groups = drawn({ l1: L1, p1: [220, 300, 600, 110], l2: [220, 640, 600, 96] });
  const beside = (x: number, y: number, width: number) => withFlow(groups, [x, y, width, 56]);
  const across = [add("e"), help("e", "l1"), help("e", "l2")];
  const overlaps = async (from: string) =>
    (await batch(from, across)).lines.filter((line) => line.includes("overlap now"));
  const line = "flow_f and team_e overlap now, which they did not before";
  assert.deepEqual(await overlaps(beside(40, 530, 780)), [line]);
  assert.deepEqual(await overlaps(beside(220, 530, 600)), []);
  const behind = beside(40, 330, 780);
  assert.deepEqual(await overlaps(behind), [line], "behind the platform");
  const lane = [add("l3", { below: "team_l1" })];
  const { lines } = await batch(behind, lane);
  assert.ok(!lines.some((said) => said.includes("overlap now")), lines.join("\n"));
});
