/**
 * An id that a batch on lanes removes and gives to something else: a remove ends every request
 * for what had it, and what the topology had of it, so that the drawing and the report take the
 * new one as any other. The same in columns: engine.test.ts, apply.test.ts.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import { TOPOLOGY } from "./engine-team-topology-fixtures.js";
import { add, batchTests, move, remove, THREE, use, work } from "./lane-batches.js";

batchTests({
  "a pair of lanes is not kept for the service that got its id": {
    from: THREE,
    ops: [{ ...work("l1", "l2"), id: "int_a" }, remove("int_a"), use("p", "l1", { id: "int_a" })],
    teams: {},
    reads: "p > l1 l2 l3",
    lines: [
      "collaboration interaction int_a: between team_l1 and team_l2",
      "team_p serves team_l1 through int_p, the one triangle of its stack",
    ],
  },
  "of two pairs of lanes under one id the last is drawn": {
    from: THREE,
    ops: [
      { ...work("l1", "l2"), id: "int_a" },
      remove("int_a"),
      { ...work("l2", "l3"), id: "int_a" },
    ],
    teams: {},
    reads: "p > l1 l2 l3, l2 - l3",
    lines: [
      "collaboration interaction int_a: between team_l1 and team_l2",
      "collaboration interaction int_a: between team_l2 and team_l3",
      "seated int_a on team_l2 and team_l3",
    ],
  },
  "a lane that takes the place and the id of one is placed, and the triangle seated on it": {
    from: THREE,
    ops: [remove("team_l3"), add("l3")],
    teams: {},
    reads: "p > l1 l2 l3",
    lines: [
      "re-seated int_p on team_l3, the lowest lane over team_p now",
      "team_p serves team_l3 too now, stacked over it",
      "placed team_l3 below team_l2",
    ],
  },
  "the triangle connects nobody yet with a lane that takes the id of its own": {
    from: THREE,
    ops: [remove("team_l3"), add("l3"), use("p", "l3", { ifAbsent: true })],
    teams: {},
    reads: "p > l1 l2 l3",
    lines: [
      "re-seated int_p on team_l3, the lowest lane over team_p now",
      "team_p serves team_l3 through int_p, the one triangle of its stack",
      "placed team_l3 below team_l2",
    ],
  },
  "a lane under the id of one that was served is none that the platform serves, where a connect names others":
    {
      from: THREE,
      ops: [remove("team_l2"), add("l2"), use("p", "l3", { ifAbsent: true })],
      teams: {
        l1: [220, 336, 600, 96],
        l2: [220, 150, 600, 96],
        l3: [220, 462, 600, 96],
        p: [220, 612, 600, 110],
      },
      reads: "p > l1 l3",
      lines: [
        "int_p already connects team_l3 and team_p; connect added none (ifAbsent)",
        "placed team_l2 above team_l1",
        "moved team_l1 down with the lanes",
        "moved team_l3 down with the lanes",
        "moved team_p down with the lanes",
        "moved int_p with team_l3 and team_p",
      ],
    },
  "a move of the lane that went moves none of its id": {
    from: THREE,
    ops: [move(["l3"], "above", "l1"), remove("team_l3"), add("l3")],
    teams: {},
    reads: "p > l1 l2 l3",
    lines: [
      "re-seated int_p on team_l3, the lowest lane over team_p now",
      "team_p serves team_l3 too now, stacked over it",
      "placed team_l3 below team_l2",
    ],
  },
  "the triangle leaves a lane whose id a team of another type takes": {
    from: THREE,
    ops: [remove("team_l3"), add("l3", { kind: "enabling" })],
    teams: { l3: [40, 150, 120, 200], p: [220, 426, 600, 110] },
    reads: "p > l1 l2",
    lines: [
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "moved team_p up with the lanes",
      "placed team_l3 left of the stream-aligned teams",
    ],
  },
  "and goes with the last lane, whatever has the id of that": {
    from: THREE,
    ops: [remove("team_l1", "team_l2", "team_l3"), add("l3", { kind: "enabling" })],
    teams: { l3: [40, 150, 120, 200] },
    reads: "",
    lines: ["placed team_l3 left of the stream-aligned teams"],
  },
  "and where the platform becomes a lane beside one with the id of its lowest": {
    from: THREE,
    ops: [remove("team_l3"), add("l3"), { op: "retype", id: "team_p", kind: "stream-aligned" }],
    teams: { l3: [220, 426, 600, 96] },
    reads: "",
    lines: [
      "team team_p: platform -> stream-aligned",
      "team_p no longer serves team_l1 and team_l2, stacked over it before",
      "placed team_l3 below team_l2",
    ],
  },
  "a team that takes the id of a lane and goes takes no triangle along": {
    from: THREE,
    ops: [remove("team_l3"), add("p", { id: "team_l3" }), remove("team_l3")],
    teams: { p: [220, 426, 600, 110] },
    reads: "p > l1 l2",
    lines: [
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "moved team_p up with the lanes",
    ],
  },
  "a team that takes the id of a platform is not said to serve no longer": {
    from: THREE,
    ops: [remove("team_p"), add("e", { id: "team_p" })],
    teams: { p: [40, 150, 120, 200] },
    reads: "",
    lines: ["placed team_p left of the stream-aligned teams"],
  },
});

test("a connect that a triangle stands in for takes back its own line alone, not that of a team before it", async () => {
  const { report, ids } = await TOPOLOGY.apply(THREE, [
    add("x", { kind: "enabling", id: "x1" }),
    remove("x1"),
    use("p", "l3", { id: "x1" }),
  ]);
  assert.deepEqual(report.created, ['enabling team x1 "X"']);
  assert.deepEqual(report.removed, ['enabling team x1 "X"']);
  assert.deepEqual([ids.created, ids.removed], [["x1"], ["x1"]]);
});

test("what an op sets of an interaction stays said where another one takes its id", async () => {
  const { report } = await TOPOLOGY.apply(THREE, [
    { op: "set", id: "int_p", set: { label: "Old" } },
    remove("int_p"),
    use("p", "l3", { id: "int_q" }),
    use("p", "l2", { id: "int_p" }),
  ]);
  assert.deepEqual(report.changed, ['x-as-a-service interaction int_p: label "Old"']);
  assert.deepEqual(report.removed, ["x-as-a-service interaction int_p"]);
});
