import { describe, expect, it } from "vitest";
import { SAMPLE_DOCUMENT } from "./sample.js";
import { Topology } from "./topology.js";
import type { InteractionShape, TeamNode } from "./types.js";

const teamAt = (id: string, x: number, width = 200): TeamNode => ({
  id,
  type: "platform",
  label: id,
  position: { x, y: 0 },
  size: { width, height: 100 },
});

const interactionAt = (x: number): InteractionShape => ({
  id: "int",
  mode: "collaboration",
  position: { x, y: 40 },
  size: { width: 40, height: 20 },
});

/** Two teams 60 apart in a team drawn around both; `first` comes last in the file. */
const TOPOLOGY = Topology.of({
  ...Topology.empty().document,
  nodes: [teamAt("around", -20, 500), teamAt("second", 260), teamAt("first", 0)],
});

const partiesAt = (x: number) => TOPOLOGY.partiesOf(interactionAt(x)).map(({ id }) => id);

describe("Topology.partiesOf", () => {
  it("names the two teams an interaction connects, the left one first", () => {
    const apart = Topology.of({ ...TOPOLOGY.document, nodes: TOPOLOGY.document.nodes.slice(1) });
    const inTheGap = interactionAt(210);
    expect(apart.partiesOf(inTheGap).map(({ id }) => id)).toEqual(["first", "second"]);
  });

  it("names the teams it overlaps where no two can be told, without one drawn around another", () => {
    expect(partiesAt(100)).toEqual(["first"]);
    expect(partiesAt(210)).toEqual(["around"]);
    expect(partiesAt(900)).toEqual([]);
  });

  it("hands on the document's own teams, for its own interactions as for any other", () => {
    const sample = Topology.of(SAMPLE_DOCUMENT);
    for (const interaction of SAMPLE_DOCUMENT.interactions) {
      const parties = sample.partiesOf(interaction);
      expect(parties).toHaveLength(2);
      for (const party of parties) expect(SAMPLE_DOCUMENT.nodes).toContain(party);
      expect(sample.partiesOf({ ...interaction })).toEqual(parties);
    }
  });
});
