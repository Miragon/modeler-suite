/**
 * Lanes that work together stand one below the other (src/engine/lane-chains.ts): the order
 * alone, then what a connect does to a stack whose lanes stand otherwise.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import { LaneChains, type LaneLink } from "../src/engine/lane-chains.js";
import { TOPOLOGY } from "./engine-team-topology-fixtures.js";
import { add, batchTests, IDLE, move, ONE_OFF, THREE, use, work } from "./lane-batches.js";
import { drawn, LANES, P } from "./lane-fixtures.js";

const link = (ends: string, isService = false): LaneLink => ({
  ends: [ends[0]!, ends[1]!],
  isService,
});

/** the lanes `a` to `z` above the break and then, after a bar, those served; the links that no order keeps in brackets */
function ordered(lanes: string, links: readonly LaneLink[], lowest?: string): string {
  const [above, served = ""] = lanes.split("|") as [string, string?];
  const rows = [...above, ...served].map((id, i) => ({ id, gap: 30, isServed: i >= above.length }));
  const chains = new LaneChains(rows, lowest);
  const left = links.filter((l) => !chains.add(l)).map(({ ends }) => ends.join(""));
  return chains.order().join("") + (left.length > 0 ? ` (${left.join(" ")})` : "");
}

test("a chain stands where its first lane does, turned as little as its links allow", () => {
  assert.equal(ordered("abcd", []), "abcd");
  assert.equal(ordered("abcd", [link("ac")]), "acbd");
  assert.equal(ordered("abcd", [link("ca")]), "acbd");
  assert.equal(ordered("abcd", [link("db"), link("ad")]), "adbc");
  // the provider stands right below the one it serves
  assert.equal(ordered("abc", [link("ab", true)]), "bac");
  assert.equal(ordered("abc", [link("ba", true)]), "abc");
  assert.equal(ordered("abcd", [link("ab"), link("bc", true)]), "cbad");
  assert.equal(ordered("abcd", [link("cd"), link("cb"), link("ad", true)]), "bcda");
});
test("a chain across the break stands next to it, and there is one", () => {
  assert.equal(ordered("ab|cd", [link("ad")]), "badc");
  assert.equal(ordered("ab|cd", [link("bd"), link("ab")]), "abdc");
  assert.equal(ordered("ab|cd", [link("ad"), link("bc")]), "badc (bc)");
  // who provides is not above the break
  assert.equal(ordered("a|b", [link("ab", true)]), "ab (ab)");
  assert.equal(ordered("a|b", [link("ba", true)]), "ab");
  // a lane has two neighbours, and one of a pair above it at most
  assert.equal(ordered("abc|d", [link("ad"), link("bd")]), "bcad (bd)");
  assert.equal(ordered("abcd", [link("ab"), link("bc"), link("bd")]), "abcd (bd)");
  // a link that cannot be is no more in the way, nor is one of other lanes
  assert.equal(ordered("abcd", [link("ab"), link("bc"), link("bd"), link("cd")]), "abcd (bd)");
  assert.equal(ordered("abcd", [link("ac"), link("bd")]), "acbd");
  assert.equal(ordered("abc|de", [link("cd"), link("ab")]), "abcde");
  // a link between the ends of a chain, and one of a lane that is not here
  assert.equal(ordered("abc", [link("ab"), link("bc"), link("ac")]), "abc (ac)");
  assert.equal(ordered("abc", [link("ax")]), "abc (ax)");
});
test("the lowest lane ends its chain, and the chain the stack", () => {
  assert.equal(ordered("abc", [], "a"), "bca");
  assert.equal(ordered("abcd", [link("ac")], "a"), "bdca");
  assert.equal(ordered("abc", [link("ab"), link("ac")], "a"), "cba (ac)");
  // one that is served besides would come above a lane that is not
  assert.equal(ordered("a|bc", [link("ab")], "b"), "acb (ab)");
  assert.equal(ordered("a|bc", [link("ab"), link("bc")], "b"), "acb (ab)");
  assert.equal(ordered("a|bc", [link("ac"), link("bc")], "b"), "acb");
});

test("lanes that share a team stand in a row, whatever their order, turned as little as that allows", () => {
  const gathered = (lanes: string, sets: readonly string[], links: readonly LaneLink[] = []) => {
    const chains = new LaneChains(
      [...lanes].map((id) => ({ id, gap: 30, isServed: false })),
      undefined,
    );
    const isKept = [...links.map((l) => chains.add(l)), ...sets.map((ids) => chains.gather(ids))];
    return `${chains.order().join("")}${isKept.map((is) => (is ? "" : " no")).join("")}`;
  };
  assert.equal(gathered("abcd", ["abc"]), "abcd");
  assert.equal(gathered("abcd", ["cba"]), "abcd");
  assert.equal(gathered("abcd", ["acd"]), "acdb");
  assert.equal(gathered("abcd", ["ac", "cd"]), "acdb");
  // from the top it would be adcb, which turns two of them
  assert.equal(gathered("abcd", ["acd", "bc"]), "bcad");
  // the inner one of two sets, and one that parts another
  assert.equal(gathered("abcde", ["ace", "ae"]), "aecbd");
  assert.equal(gathered("abcd", ["ab", "bc", "bd"]), "abcd no");
  assert.equal(gathered("abcd", ["ad"], [link("ab"), link("bc"), link("cd")]), "abcd no");
  assert.equal(gathered("abc", ["ax"]), "abc no");
});
test("one pair goes over the break, whichever others stand together", () => {
  const chains = new LaneChains(
    [..."abcde"].map((id) => ({ id, gap: 30, isServed: id > "c" })),
    undefined,
  );
  assert.deepEqual([chains.add(link("ab")), chains.add(link("cd"))], [true, true]);
  assert.equal(chains.add(link("be")), false);
  assert.equal(chains.order().join(""), "abcde");
});
test("a search that finds no order ends all the same", () => {
  const lanes = [..."abcdefghijklmnopqrst"];
  const chains = new LaneChains(
    lanes.map((id) => ({ id, gap: 30, isServed: false })),
    undefined,
  );
  assert.equal(chains.gather(lanes), true);
  assert.equal(chains.add(link("ab", true)), true);
  // each of the two would stand right below the other
  assert.equal(chains.add(link("ba", true)), false);
  assert.equal(chains.order()[0], "b");
});

batchTests({
  "two lanes connect that the break has parted, with another between them": {
    from: ONE_OFF,
    ops: [work("l1", "l3")],
    teams: { l2: [220, 402, 600, 96], l3: [220, 276, 600, 96] },
    reads: "p > l2 l3, l1 - l3 (114)",
    lines: [
      "collaboration interaction int_l1_l3: between team_l1 and team_l3",
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "moved team_l3 up with the lanes",
      "moved team_l2 down with the lanes",
      "seated int_l1_l3 on team_l1 and team_l3",
    ],
  },
  "two lanes connect that stand next to the break already": {
    from: ONE_OFF,
    ops: [work("l1", "l2")],
    teams: {},
    reads: "p > l2 l3, l1 - l2 (114)",
    lines: [
      "collaboration interaction int_l1_l2: between team_l1 and team_l2",
      "seated int_l1_l2 on team_l1 and team_l2",
    ],
  },
  "two lanes of a platform connect across another one": {
    from: THREE,
    ops: [work("l1", "l3")],
    teams: { l2: [220, 402, 600, 96], l3: [220, 276, 600, 96] },
    reads: "p > l1 l2 l3, l1 - l3",
    lines: [
      "collaboration interaction int_l1_l3: between team_l1 and team_l3",
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "moved team_l3 up with the lanes",
      "moved team_l2 down with the lanes",
      "seated int_l1_l3 on team_l1 and team_l3",
    ],
  },
  "the lowest of three lanes that work together goes to the break with the others": {
    from: drawn(
      {
        l1: [220, 90, 600, 96],
        l2: LANES.l2,
        l3: LANES.l3,
        l4: [220, 528, 600, 96],
        p: [220, 678, 600, 110],
      },
      { p: ["x-as-a-service", 520, 651], w: ["collaboration", 520, 513] },
    ),
    ops: [work("l1", "l3")],
    teams: { l2: [220, 528, 600, 96], l3: [220, 276, 600, 96], l4: [220, 402, 600, 96] },
    reads: "p > l2 l3 l4, l1 - l3 (114), l3 - l4",
    lines: [
      "collaboration interaction int_l1_l3: between team_l1 and team_l3",
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "moved team_l3 up with the lanes",
      "moved team_l4 up with the lanes",
      "moved team_l2 down with the lanes",
      "moved int_w with team_l3 and team_l4",
      "seated int_l1_l3 on team_l1 and team_l3",
    ],
  },
  "a lane is to serve the one below it: they change places": {
    from: IDLE,
    ops: [use("l1", "l2")],
    teams: { l1: [220, 276, 600, 96], l2: [220, 150, 600, 96] },
    reads: "l1 > l2",
    lines: [
      "x-as-a-service interaction int_l1_l2: team_l1 provides to team_l2",
      "moved team_l2 up with the lanes",
      "moved team_l1 down with the lanes",
      "seated int_l1_l2 on team_l2 and team_l1",
    ],
  },
  "a lane works with a platform that serves nobody: it goes lowest": {
    from: IDLE,
    ops: [work("l1", "p")],
    teams: { l1: [220, 402, 600, 96], l2: [220, 150, 600, 96], l3: [220, 276, 600, 96] },
    reads: "l1 - p",
    lines: [
      "collaboration interaction int_l1_p: between team_l1 and team_p",
      "moved team_l2 up with the lanes",
      "moved team_l3 up with the lanes",
      "moved team_l1 down with the lanes",
      "seated int_l1_p on team_l1 and team_p",
    ],
  },
  "a lane works with the one that works with the platform: that stays lowest": {
    from: drawn({ ...LANES, p: P }, { p: ["collaboration", 520, 525] }),
    ops: [work("l1", "l3")],
    teams: { l1: [220, 276, 600, 96], l2: [220, 150, 600, 96] },
    reads: "l1 - l3, l3 - p",
    lines: [
      "collaboration interaction int_l1_l3: between team_l1 and team_l3",
      "moved team_l2 up with the lanes",
      "moved team_l1 down with the lanes",
      "seated int_l1_l3 on team_l1 and team_l3",
    ],
  },
  "a lane works with a platform beside the one that serves it": {
    from: drawn(
      { ...LANES, p: [220, 552, 290, 110], p2: [530, 552, 290, 110] },
      { p: ["x-as-a-service", 365, 525] },
    ),
    ops: [work("l1", "p2")],
    teams: { l1: [220, 402, 600, 96], l2: [220, 150, 600, 96], l3: [220, 276, 600, 96] },
    reads: "p > l1 l2 l3, l1 - p2",
    lines: [
      "collaboration interaction int_l1_p2: between team_l1 and team_p2",
      "re-seated int_p on team_l1, the lowest lane over team_p now",
      "moved team_l2 up with the lanes",
      "moved team_l3 up with the lanes",
      "moved team_l1 down with the lanes",
      "seated int_l1_p2 on team_l1 and team_p2",
    ],
  },
});

test("what no order of the lanes can say is refused, and nothing that stands is parted for it", async () => {
  const together = drawn(
    { ...LANES, p: P },
    { a: ["collaboration", 520, 261], b: ["collaboration", 520, 387] },
  );
  const cases = [
    // a lane has two neighbours
    [together, [add("l4"), work("l2", "l4")]],
    // the lowest lane is served through the one it provides to
    [drawn({ ...LANES, p: P }, { a: ["x-as-a-service", 520, 387] }), [work("l2", "p")]],
    // a move of the batch says where a lane stands
    [THREE, [move(["l1"], "below", "l3"), work("l1", "l2")]],
    [IDLE, [move(["l1"], "above", "l2"), work("l1", "p")]],
  ] as const;
  const between: string[] = [];
  for (const [from, ops] of cases) {
    const { code, message } = await TOPOLOGY.refusal(from, ops);
    between.push(`${code}${/: team_\w+ lies between them/.exec(message)?.[0]}`);
  }
  const lies = (lane: string): string => `not-facing: team_${lane} lies between them`;
  assert.deepEqual(between, ["l3", "l3", "l3", "l2"].map(lies));
});
