/**
 * The search for room for a team beside its lanes (src/engine/side-room.ts). Who makes room for
 * whom: lane-sides.test.ts.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import { TOPOLOGY } from "./engine-team-topology-fixtures.js";
import { add, work } from "./lane-batches.js";
import { drawn, type Rect, type Sign } from "./lane-fixtures.js";

test("the search ends, however many teams on both sides could make room for one", async () => {
  // beside each lane but the lowest a team on both sides stands low, at the top one that cannot leave
  const teams: Record<string, Rect> = {};
  const signs: Record<string, Sign> = {};
  const count = 30;
  for (let i = 0; i < count; i++) {
    const y = 150 + 126 * i;
    teams[`l${i}`] = [220, y, 600, 96];
    if (i === count - 1) break;
    teams[`s${i}`] = [880, y + 86, 170, 100];
    teams[`e${i}`] = [-10, y + 86, 170, 100];
    signs[`s${i}`] = ["collaboration", 850, y + 91, [112, 10]];
    signs[`e${i}`] = ["collaboration", 190, y + 91, [112, 10]];
  }
  const at = { s97: [880, 130], s98: [1110, 130], e97: [-10, 130], e98: [-240, 130] } as const;
  for (const [id, [x, y]] of Object.entries(at)) teams[id] = [x, y, 170, 100];
  signs.t1 = ["collaboration", 1080, 180];
  signs.t2 = ["collaboration", -40, 180];
  const from = drawn(teams, signs);
  const refused = await TOPOLOGY.refusal(from, [add("s"), work("s", `l${count - 1}`)]);
  assert.equal(
    refused.message,
    'op 1 (connect): no room for team_s beside team_l29 on either side: team_s28 and team_e28 are in the way; send instead {"op":"move","ids":["team_s"],"below":"team_l29"}, then this connect again',
  );
  assert.deepEqual(refused.details, {
    op: 1,
    ids: ["team_s", "team_l29", "team_s28", "team_e28"],
    send: { op: "move", ids: ["team_s"], below: "team_l29" },
  });
});
