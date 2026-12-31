/** Which interaction two teams have, as a drawing says it (src/engine/connections.ts). */
import assert from "node:assert/strict";
import { test } from "vitest";

import { TOPOLOGY } from "./engine-team-topology-fixtures.js";
import { use } from "./lane-batches.js";
import { drawn, L1, L2, LANES, P } from "./lane-fixtures.js";

const connected = async (from: string): Promise<readonly string[]> => {
  const { report } = await TOPOLOGY.apply(from, [use("p", "l3", { ifAbsent: true })]);
  return [...report.created, ...report.notes];
};

test("of two on one pair the first by id counts, whatever the order in the file", async () => {
  const from = drawn(
    { ...LANES, p: P },
    { p: ["x-as-a-service", 620, 525], a: ["x-as-a-service", 360, 525] },
  );
  assert.deepEqual(await connected(from), [
    "int_a already connects team_l3 and team_p; connect added none (ifAbsent)",
  ]);
});

test("one that lies on three teams connects none of them", async () => {
  const from = drawn(
    { ...LANES, p: [220, 552, 285, 110], p2: [535, 552, 285, 110] },
    { a: ["x-as-a-service", 520, 525] },
  );
  assert.deepEqual(await connected(from), [
    "x-as-a-service interaction int_p_l3: team_p provides to team_l3",
  ]);
});

test("a service that lanes have already is named with its provider, also one that no triangle stands for", async () => {
  const from = drawn(
    { l1: L1, l2: L2, s: [400, 426, 240, 110] },
    { s: ["x-as-a-service", 520, 399] },
  );
  assert.equal(
    (await TOPOLOGY.refusal(from, [use("s", "l2")])).message,
    "op 0 (connect): int_s already connects team_l2 and team_s; it is an x-as-a-service from team_s already",
  );
});
