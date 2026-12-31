/** What a connect with a lane offers where both sides of the lane are taken (src/engine/upright-offer.ts). */
import assert from "node:assert/strict";
import { test } from "vitest";

import type { Ops } from "@miragon/modeler-operations/conformance";

import { TOPOLOGY } from "./engine-team-topology-fixtures.js";
import { add, batch, help } from "./lane-batches.js";
import { drawn, LANES, P, SERVES } from "./lane-fixtures.js";

const helper = (y: number) => [40, y, 120, 120] as const;
const subsystem = (y: number) => [880, y - 15, 170, 150] as const;
/** the first lane has a team at either side */
const FIRST = drawn(
  { ...LANES, p: P, e: helper(138), s: subsystem(138) },
  { p: SERVES, e: ["facilitating", 190, 198], s: ["collaboration", 850, 198] },
);
/** the lowest has, with a platform under it and without one */
const LOWEST = { ...LANES, e: helper(390), s: subsystem(390) };
const BESIDE = {
  e: ["facilitating", 190, 450],
  s: ["collaboration", 850, 450],
} as const;

test("a lane with a team at either side has a third one above it, or below where nothing stands", async () => {
  const cases: readonly (readonly [string, string, string, readonly number[]])[] = [
    [FIRST, "l1", "above", [460, -104, 120, 200]],
    [drawn(LOWEST, BESIDE), "l3", "below", [460, 552, 120, 200]],
  ];
  for (const [from, lane, side, at] of cases) {
    const ops: Ops = [add("e2"), help("e2", lane)];
    const refusal = await TOPOLOGY.refusal(from, ops);
    const send = { op: "move", ids: ["team_e2"], [side]: `team_${lane}` };
    assert.equal(
      refusal.message,
      `op 1 (connect): no room for team_e2 beside team_${lane} on either side: team_e and team_s are in the way; ` +
        `send instead ${JSON.stringify(send)}, then this connect again`,
    );
    assert.deepEqual(refusal.details?.send, send);
    const { teams } = await batch(from, [ops[0]!, send, ops[1]!]);
    assert.deepEqual(teams, { e2: at });
  }
});

test("neither is offered where the batch would not pass with it, nor for a team that works with two lanes", async () => {
  const served = drawn({ ...LOWEST, p: P }, { ...BESIDE, p: SERVES });
  const cases: readonly (readonly [string, Ops, string])[] = [
    [
      served,
      [add("e2"), help("e2", "l3")],
      "team_l3 on either side: team_e and team_s are in the way; leave this connect out",
    ],
    [
      FIRST,
      [add("e2"), help("e2", "l1"), help("e2", "l2")],
      "team_l1 and team_l2 on either side: team_e and team_s are in the way; leave one of these connects out",
    ],
  ];
  for (const [from, ops, message] of cases) {
    const refusal = await TOPOLOGY.refusal(from, ops);
    assert.equal(refusal.message, `op 1 (connect): no room for team_e2 beside ${message}`);
    assert.equal(refusal.details?.send, undefined);
  }
});
