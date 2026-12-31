/** Which teams an arrow reaches over (src/engine/flow-span.ts). What an engine makes of it: flow-spans.test.ts. */
import assert from "node:assert/strict";
import { test } from "vitest";

import { Topology } from "@miragon/team-topologies-schema-model";

import { Box } from "../src/engine/box.js";
import { TeamSpans } from "../src/engine/flow-span.js";
import { parsed } from "./engine-team-topology-fixtures.js";
import { drawn } from "./lane-fixtures.js";
import { answersEverywhere } from "./moved-drawings.js";

test("an arrow 40 inside the outermost teams reaches over them, one 40.01 inside does not, at every hundredth of the canvas", async () => {
  const teams = parsed(drawn({ l1: [220, 150, 320, 96] }));
  const reaches = (x: number, right: number): Promise<string[]> => {
    const size = { width: Box.hundredths(right - x), height: 56 };
    const flows = [{ id: "flow_a", label: "Flow", position: { x, y: 40 }, size }];
    return answersEverywhere(Topology.of({ ...teams, flows }).text(), (moved) => {
      const doc = parsed(moved);
      return new TeamSpans(doc.nodes).reachOf(Box.of(doc.flows[0]!)) ?? "none";
    });
  };
  assert.deepEqual(await reaches(260, 500), ["all teams"]);
  assert.deepEqual(await reaches(260.01, 500), ["none"]);
  assert.deepEqual(await reaches(260, 499.99), ["none"]);
});
