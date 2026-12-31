/**
 * The notes on lanes and the teams beside them in a batch: a new one on a team left of them
 * stands below it, on what stands between them beside them (src/engine/default-places.ts), and one that stands there goes with its lower edge
 * (src/engine/follow.ts).
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import type { Ops } from "@miragon/modeler-operations/conformance";
import { Topology } from "@miragon/team-topologies-schema-model";

import { parsed, TOPOLOGY } from "./engine-team-topology-fixtures.js";
import { add, help, remove, SIDES, THREE, use } from "./lane-batches.js";
import { drawn, L1, LANES, P, type Rect, SERVES } from "./lane-fixtures.js";

type Op = Ops[number];

/** a platform beside the second lane */
const WITH_LEFT = drawn(
  { ...LANES, p: P, p2: [-200, 269, 360, 110] },
  { p: SERVES, p2: ["collaboration", 190, 324] },
);

const note = (on: string): Op => ({ op: "add", kind: "annotation", text: "T", id: "ann_n", on });

/** the drawing with a note `at` on a team */
function noted(from: string, on: string, [x, y, width, height]: Rect): string {
  const annotation = {
    id: "ann_n",
    text: "T",
    position: { x, y },
    size: { width, height },
    attachedTo: on,
  };
  return Topology.of({ ...parsed(from), annotations: [annotation] }).text();
}

/** where the one note stands after a batch, and what the report says of it */
async function noteAfter(from: string, ops: Ops): Promise<readonly [Rect, string[]]> {
  const { text, report } = await TOPOLOGY.apply(from, ops);
  const { position, size } = parsed(text).annotations[0]!;
  const lines = (report.format ?? []).filter((line) => line.includes("ann_n"));
  return [[position.x, position.y, size.width, size.height], lines];
}

test("a new note on a team left of the lanes stands below it, clear of the lanes", async () => {
  const below = ["placed ann_n below team_e"];
  assert.deepEqual(await noteAfter(SIDES, [note("team_e")]), [[-4, 396, 200, 64], below]);
  // on what it does with a lane
  assert.deepEqual(await noteAfter(SIDES, [note("int_e2")]), [[-4, 396, 200, 64], below]);
  // as high as the batch makes the team
  const wider = [help("e", "l3"), note("team_e")];
  assert.deepEqual(await noteAfter(SIDES, wider), [[-4, 522, 200, 64], below]);
  // beside the platform
  const low = drawn({ ...LANES, p: P, e: [40, 547, 120, 120] }, { p: SERVES });
  assert.deepEqual(await noteAfter(low, [note("team_e")]), [[-4, 691, 200, 64], below]);
  const left = drawn({ ...LANES, p: P, s: [-10, 123, 170, 150] }, { p: SERVES });
  const underSubsystem = ["placed ann_n below team_s"];
  assert.deepEqual(await noteAfter(left, [note("team_s")]), [[-10, 297, 200, 64], underSubsystem]);
  const fresh = [add("e"), help("e", "l2"), note("team_e")];
  assert.deepEqual(await noteAfter(THREE, fresh), [[-4, 408, 200, 64], below]);
});
test("one that has room there stands under its left edge", async () => {
  const wide = drawn({ ...LANES, p: P, e: [-300.4, 150, 460, 222.3] }, { p: SERVES });
  assert.deepEqual(await noteAfter(wide, [note("team_e")]), [
    [-300, 396, 200, 64],
    ["placed ann_n below team_e"],
  ]);
});
test("a note goes as far as the edge of its team, to the hundredth", async () => {
  const lane = noted(
    drawn(
      { l1: [219.54, 150, 600, 96], p: [219.54, 300, 600, 110] },
      { p: ["x-as-a-service", 519.54, 273] },
    ),
    "team_l1",
    [860, 166, 200, 64],
  );
  // the lane ends at 1049 over the new team
  assert.deepEqual((await noteAfter(lane, [add("s"), use("s", "l1")]))[0], [1089.46, 166, 200, 64]);
  const helper = noted(
    drawn(
      {
        l1: [220.47, 149.55, 600, 96],
        l2: [220.47, 275.65, 600, 96],
        e: [40.47, 275.65, 120, 96],
      },
      { e: ["collaboration", 190.47, 323.65] },
    ),
    "team_e",
    [-4, 396, 200, 64],
  );
  assert.deepEqual((await noteAfter(helper, [help("e", "l1")]))[0], [-4.47, 396.35, 200, 64]);
});
test("a new note on what stands between the lanes stands beside them, right before left", async () => {
  const [right, left] = ["right", "left"].map((side) => [`placed ann_n ${side} of the lanes`]);
  assert.deepEqual(await noteAfter(THREE, [note("int_p")]), [[860, 493, 200, 64], right]);
  const between = drawn({ ...LANES, p: P }, { p: SERVES, l1: ["collaboration", 520, 261] });
  assert.deepEqual((await noteAfter(between, [note("int_l1")]))[0], [860, 229, 200, 64]);
  // on beside the lanes and the platform where a team stands there, left where these end before it is clear
  const beside = (height: number, more = {}) =>
    drawn({ ...LANES, p: P, s: [880, 150, 170, height], ...more }, { p: SERVES });
  const cases: readonly [string, string, Rect][] = [
    [beside(408), "int_p", [860, 598, 200, 64]],
    [beside(409), "int_p", [-20, 493, 200, 64]],
    // below the platform where both margins are full, whatever stands lower beside them
    [
      beside(512, {
        e: [40, 150, 120, 512],
        l4: [-700, 1200, 600, 96],
        l5: [1200, 1200, 600, 96],
      }),
      "int_p",
      [604, 702, 200, 64],
    ],
    // left where the canvas ends on the right
    [
      drawn(
        { l1: [999_300, 150, 600, 96], p: [999_300, 300, 600, 110] },
        { p: ["x-as-a-service", 999_600, 273] },
      ),
      "int_p",
      [999_060, 241, 200, 64],
    ],
    [
      drawn(
        { l1: [220.3, 150, 600, 96], l2: [220.3, 276, 600, 96] },
        { l1: ["collaboration", 520, 261] },
      ),
      "int_l1",
      [860, 229, 200, 64],
    ],
  ];
  for (const [from, on, at] of cases) assert.deepEqual((await noteAfter(from, [note(on)]))[0], at);
  assert.deepEqual((await noteAfter(beside(409), [note("int_p")]))[1], left);
});
test("any other new note stands right of what it is on", async () => {
  const cases: readonly [string, string, Rect][] = [
    [SIDES, "team_s", [1090, 292, 200, 64]],
    [SIDES, "team_p", [860, 575, 200, 64]],
    // one above the lanes, one that has none at its height
    [drawn({ ...LANES, e: [40, 0, 120, 120] }), "team_e", [200, 28, 200, 64]],
    // one below them
    [drawn({ ...LANES, e: [40, 600, 120, 120] }), "team_e", [200, 628, 200, 64]],
    // a platform left of the lanes, and what it does with one
    [WITH_LEFT, "team_p2", [200, 702, 200, 64]],
    [WITH_LEFT, "int_p2", [286, 702, 200, 64]],
    // what connects no teams, or three, and the triangle of a platform under columns
    [
      drawn(
        { l1: L1, p: [220, 300, 380, 110], p2: [230, 310, 140, 40] },
        { p: ["x-as-a-service", 330, 273, [88, 90]] },
      ),
      "int_p",
      [414, 450, 200, 64],
    ],
    [drawn(LANES, { x: ["collaboration", 1000, 40] }), "int_x", [1096, 8, 200, 64]],
    [
      drawn(
        { l1: [220, 150, 240, 96], l2: [520, 150, 240, 96], p: [220, 300, 540, 110] },
        { p: ["x-as-a-service", 340, 273] },
      ),
      "int_p",
      [424, 450, 200, 64],
    ],
    // a team left of a column
    [
      drawn({ l1: [220, 150, 240, 96], l2: [520, 150, 240, 96], e: [40, 138, 120, 120] }),
      "team_e",
      [200, 286, 200, 64],
    ],
    // one between lanes: below them
    [
      drawn({
        l1: [0, 150, 240, 96],
        l2: [600, 150, 240, 96],
        l3: [600, 276, 240, 96],
        e: [300, 138, 120, 120],
      }),
      "team_e",
      [460, 412, 200, 64],
    ],
  ];
  for (const [from, on, at] of cases) assert.deepEqual((await noteAfter(from, [note(on)]))[0], at);
});
test("a note below a team goes with its lower edge, with a line", async () => {
  const from = noted(SIDES, "team_e", [40, 396, 156, 72]);
  const along = ["moved ann_n with team_e"];
  assert.deepEqual(await noteAfter(from, [help("e", "l3")]), [[40, 522, 156, 72], along]);
  assert.deepEqual(await noteAfter(from, [remove("team_l2")]), [[40, 282, 156, 72], along]);
  const wide = noted(SIDES, "team_e", [-140, 150, 156, 72]);
  assert.deepEqual(await noteAfter(wide, [help("e", "l3")]), [[-140, 150, 156, 72], []]);
});
