/**
 * The first stream-aligned teams of a topology (src/engine/first-teams.ts): lanes, or columns
 * where the batch asks for these or for what lanes cannot say, but never columns that say
 * something else.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import { parsed, TOPOLOGY, topology } from "./engine-team-topology-fixtures.js";
import { add, batch, batchTests, move, use, work } from "./lane-batches.js";
import { drawn } from "./lane-fixtures.js";

const NEW = topology([]);

batchTests({
  "a new lane that is not served and the one it works with stand on both sides of the break": {
    from: NEW,
    ops: [
      add("l1"),
      add("l2"),
      add("l3"),
      add("p"),
      use("p", "l1"),
      use("p", "l2"),
      work("l2", "l3"),
    ],
    teams: {
      l1: [220, 462, 600, 96],
      l2: [220, 336, 600, 96],
      l3: [220, 150, 600, 96],
      p: [220, 612, 600, 110],
    },
    reads: "p > l1 l2, l2 - l3 (114)",
    lines: [
      "x-as-a-service interaction int_p_l1: team_p provides to team_l1",
      "collaboration interaction int_l2_l3: between team_l2 and team_l3",
      "team_p serves team_l2 through int_p_l1, the one triangle of its stack",
      "placed team_l3 above team_l2",
      "placed team_l2 below team_l3",
      "placed team_l1 below team_l2",
      "placed team_p under team_l1",
      "team_p serves team_l2 and team_l1 only; team_l3 stands above the gap, connect it too if the platform serves it",
      "seated int_p_l1 on team_l1 and team_p",
      "seated int_l2_l3 on team_l3 and team_l2",
    ],
  },
  "a new lane works with a platform, and one after it joins": {
    from: NEW,
    ops: [add("p"), add("l1"), add("l2"), work("p", "l1")],
    teams: { l1: [220, 276, 600, 96], l2: [220, 150, 600, 96], p: [220, 426, 600, 110] },
    reads: "l1 - p",
    lines: [
      "collaboration interaction int_p_l1: between team_p and team_l1",
      "placed team_l2 above team_l1",
      "placed team_l1 below team_l2",
      "placed team_p under team_l1",
      "seated int_p_l1 on team_l1 and team_p",
    ],
  },
  "a platform serves a subsystem beside the first team": {
    from: NEW,
    ops: [add("l1"), add("p"), add("s"), use("p", "s")],
    teams: { l1: [220, 150, 600, 96], p: [220, 300, 830, 110], s: [880, 123, 170, 150] },
    reads: "p > s",
    lines: [
      "x-as-a-service interaction int_p_s: team_p provides to team_s",
      "placed team_l1 as the first lane",
      "widened team_p under team_s",
      "placed team_s right of team_l1, over the end of team_p",
      "seated int_p_s on team_s and team_p",
    ],
  },
  "a platform serves one team and works with the other": {
    from: NEW,
    ops: [add("l1"), add("l2"), add("p"), use("p", "l1"), work("l2", "p")],
    teams: { l1: [220, 150, 600, 96], l2: [220, 464, 600, 96], p: [220, 300, 600, 110] },
    reads: "p > l1, l2 - p",
    lines: [
      "x-as-a-service interaction int_p_l1: team_p provides to team_l1",
      "collaboration interaction int_l2_p: between team_l2 and team_p",
      "placed team_l1 as the first lane",
      "placed team_p under team_l1",
      "placed team_l2 below team_p",
      "seated int_p_l1 on team_l1 and team_p",
      "seated int_l2_p on team_p and team_l2",
    ],
  },
  "columns say why they are no lanes: a platform has one place over it and one below": {
    from: NEW,
    ops: [
      add("l1"),
      add("l2"),
      add("l3"),
      add("p"),
      use("p", "l3"),
      work("l1", "p"),
      work("l2", "p"),
    ],
    teams: {
      l1: [240, 200, 240, 96],
      l2: [560, 200, 240, 96],
      l3: [880, 200, 240, 96],
      p: [240, 350, 880, 130],
    },
    reads: "p > l3, l1 - p, l2 - p",
    lines: [
      "x-as-a-service interaction int_p_l3: team_p provides to team_l3",
      "collaboration interaction int_l1_p: between team_l1 and team_p",
      "collaboration interaction int_l2_p: between team_l2 and team_p",
      "drawn in columns, not lanes: no place next to team_p for team_l2: the lanes it serves stand over it, and team_l1 below it",
      "placed team_l1 as the first stream-aligned team",
      "placed team_l2 as the next column",
      "placed team_l3 as the next column",
      "placed team_p below the stream-aligned teams",
      "widened team_p to reach team_l3",
      "seated int_p_l3 on team_l3 and team_p",
      "seated int_l1_p on team_l1 and team_p",
      "seated int_l2_p on team_l2 and team_p",
    ],
  },
  "hints put the teams beside each other": {
    from: NEW,
    ops: [add("l1"), add("l2", { rightOf: "team_l1" }), add("l3", { rightOf: "team_l2" })],
    teams: { l1: [240, 200, 240, 96], l2: [560, 200, 240, 96], l3: [880, 200, 240, 96] },
    reads: "",
    lines: [
      "placed team_l1 as the first stream-aligned team",
      "placed team_l2 right of team_l1",
      "placed team_l3 right of team_l2",
    ],
  },
  "a move does": {
    from: NEW,
    ops: [add("l1"), add("l2"), move(["l2"], "rightOf", "l1")],
    teams: { l1: [240, 200, 240, 96], l2: [560, 200, 240, 96] },
    reads: "",
    lines: ["placed team_l1 as the first stream-aligned team", "placed team_l2 as the next column"],
  },
  "a team beside one of several lanes makes no columns of them": {
    from: NEW,
    ops: [add("l1"), add("l2"), add("l3", { rightOf: "team_l1" })],
    teams: { l1: [220, 150, 600, 96], l2: [220, 276, 600, 96], l3: [880, 150, 240, 96] },
    reads: "",
    lines: [
      "placed team_l1 above team_l2",
      "placed team_l2 below team_l1",
      "placed team_l3 right of team_l1",
    ],
  },
  "lanes that a platform serves stay lanes, with a team beside one that a hint puts there": {
    from: NEW,
    ops: [
      add("l1"),
      add("l2", { rightOf: "team_l1" }),
      add("l3", { below: "team_l1" }),
      add("p"),
      use("p", "l1"),
      use("p", "l3"),
    ],
    teams: {
      l1: [220, 150, 600, 96],
      l2: [880, 150, 240, 96],
      l3: [220, 276, 600, 96],
      p: [220, 426, 600, 110],
    },
    reads: "p > l1 l3",
    lines: [
      "x-as-a-service interaction int_p_l3: team_p provides to team_l3",
      "team_p serves team_l1 through int_p_l3, the one triangle of its stack",
      "placed team_l1 above team_l3",
      "placed team_l3 below team_l1",
      "placed team_p under team_l3",
      "placed team_l2 right of team_l1",
      "seated int_p_l3 on team_l3 and team_p",
    ],
  },
  "on a platform that stands": {
    from: topology([{ id: "team_p", type: "platform", x: 240, y: 350 }]),
    ops: [add("l1"), add("l2"), use("p", "l1"), work("l2", "p")],
    teams: { l1: [240, 200, 600, 96], l2: [240, 534, 600, 96] },
    reads: "p > l1, l2 - p",
    lines: [
      "x-as-a-service interaction int_p_l1: team_p provides to team_l1",
      "collaboration interaction int_l2_p: between team_l2 and team_p",
      "placed team_l1 as the first lane",
      "placed team_l2 below team_p",
      "seated int_p_l1 on team_l1 and team_p",
      "seated int_l2_p on team_p and team_l2",
    ],
  },
  "lanes over a platform that is drawn around others": {
    from: drawn({ p: [220, 552, 600, 260], p2: [260, 702, 240, 90], p3: [540, 702, 240, 90] }),
    ops: [add("l1"), add("l2"), add("l3"), use("p", "l1"), use("p", "l2"), use("p", "l3")],
    teams: {
      l1: [220, 402, 600, 96],
      l2: [220, 528, 600, 96],
      l3: [220, 654, 600, 96],
      p: [220, 804, 600, 260],
      p2: [260, 954, 240, 90],
      p3: [540, 954, 240, 90],
    },
    reads: "p > l1 l2 l3, p2 in p, p3 in p",
    lines: [
      "x-as-a-service interaction int_p_l3: team_p provides to team_l3",
      "team_p serves team_l1 and team_l2 through int_p_l3, the one triangle of its stack",
      "placed team_l1 above team_l2",
      "placed team_l2 below team_l1",
      "placed team_l3 below team_l2",
      "moved team_p down with the lanes",
      "moved team_p2 down with the lanes",
      "moved team_p3 down with the lanes",
      "seated int_p_l3 on team_l3 and team_p",
    ],
  },
});

test("a note on a connect that the triangle of a later one stands for does not make columns of the lanes", async () => {
  const note = { op: "add", kind: "annotation", text: "Every day", id: "ann_n", on: "$first" };
  const ops = [
    add("l1"),
    add("l2"),
    add("p"),
    use("p", "l1", { as: "$first" }),
    note,
    use("p", "l2"),
  ];
  const { teams, reads, text } = await batch(NEW, ops);
  assert.deepEqual(teams, {
    l1: [220, 150, 600, 96],
    l2: [220, 276, 600, 96],
    p: [220, 426, 600, 110],
  });
  assert.equal(reads, "p > l1 l2");
  assert.deepEqual(
    parsed(text).annotations.map((n) => n.attachedTo),
    ["int_p_l2"],
  );
});

test("a refusal of the first teams: in the words of the lanes, or with what helps in columns", async () => {
  const cases = [
    // columns would have the platform serve l3 too
    [
      add("l1"),
      add("l2"),
      add("l3"),
      add("p"),
      use("p", "l2"),
      work("l1", "l2"),
      move(["l3"], "above", "l2"),
      use("l2", "l3"),
    ],
    // columns would draw the service of the platform beside the subsystem, where it reads as none
    [
      add("l1"),
      add("p"),
      add("e"),
      add("s"),
      use("p", "s"),
      move(["s"], "below", "e"),
      work("e", "s"),
    ],
    // of two platforms that share one lane columns know no more than that one lies in the way
    [
      add("l1"),
      add("l2"),
      add("l3"),
      add("p1"),
      use("p1", "l1"),
      use("p1", "l2"),
      add("p2"),
      use("p2", "l2"),
      use("p2", "l3"),
    ],
  ];
  const leave = "; leave this connect out";
  const messages = [
    `op 7 (connect): team_l2 and team_l3 do not face each other: team_l1 lies between them${leave}`,
    `op 4 (connect): team_p and team_s do not face each other${leave}`,
    "op 8 (connect): no place for team_p2 under team_l3 and team_l2: team_p1 serves team_l2 and not team_l3, so a gap parts them; connect team_p1 to team_l3 too, or leave this connect out",
  ];
  for (const [i, ops] of cases.entries())
    assert.equal((await TOPOLOGY.refusal(NEW, ops)).message, messages[i]);
  // a topology that has one stays with what it is
  const lanes = [add("l1"), add("l2"), add("l3"), add("p"), use("p", "l3"), work("l1", "p")];
  const { text } = await TOPOLOGY.apply(NEW, lanes);
  assert.equal((await TOPOLOGY.refusal(text, [work("l2", "p")])).code, "no-room");
});

test("a team beside the platform of a new diagram works with it, and the next one is a lane it serves", async () => {
  const first = await batch(NEW, [add("l1"), add("p"), use("p", "l1")]);
  const second = await batch(first.text, [add("l2", { rightOf: "team_p" }), work("l2", "p")]);
  const { teams, reads } = await batch(second.text, [add("l3"), use("p", "l3")]);
  assert.deepEqual(teams, {
    l2: [880, 433, 240, 96],
    l3: [220, 276, 600, 96],
    p: [220, 426, 600, 110],
  });
  assert.equal(reads, "p > l1 l3, l2 - p");
});

test("what a set makes a service of one team of a new diagram serves that one alone", async () => {
  const ops = [add("l1"), add("l2"), add("p"), work("l2", "p")];
  const { text } = await batch(NEW, ops);
  const set = { op: "set", id: "int_l2_p", set: { mode: "x-as-a-service" } };
  const { teams, reads } = await batch(text, [set]);
  // the first team stands above the break
  assert.deepEqual(teams, { l2: [220, 336, 600, 96], p: [220, 486, 600, 110] });
  assert.equal(reads, "p > l2");
});
