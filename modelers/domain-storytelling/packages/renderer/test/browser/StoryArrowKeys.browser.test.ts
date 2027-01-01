import type CommandStack from "diagram-js/lib/command/CommandStack";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type { Connection, Shape } from "diagram-js/lib/model/Types";
import { EXAMPLE_DOCUMENT } from "@miragon/domain-storytelling-schema-model";
import { afterEach, describe, expect, it } from "vitest";
import type { CollaborativeDomainStoryModeler } from "../../src/index.js";
import { canvasSvg, mounts } from "./support/mount.js";
import { keyOn } from "./support/pointer.js";
import { FIRST_ACTIVITY, MOVIEGOER } from "./support/stories.js";

const BENT = [
  { x: 175, y: 188 },
  { x: 260, y: 60 },
  { x: 350, y: 188 },
];

interface Story {
  domainStory: { businessObjects: { id: string; waypoints?: object[] }[] };
}

/** The example, the first activity with a bend the user drew. */
async function bentStory(): Promise<CollaborativeDomainStoryModeler> {
  const story = JSON.parse(EXAMPLE_DOCUMENT) as Story;
  story.domainStory.businessObjects.find(({ id }) => id === FIRST_ACTIVITY)!.waypoints = BENT;
  const modeler = mounts.modeler();
  await modeler.importText(JSON.stringify(story));
  return modeler;
}

const registryOf = (modeler: CollaborativeDomainStoryModeler) =>
  modeler.diagram.get<ElementRegistry>("elementRegistry");

function pressWith(modeler: CollaborativeDomainStoryModeler, key: string, ...ids: string[]): void {
  const registry = registryOf(modeler);
  modeler.diagram.get<Selection>("selection").select(ids.map((id) => registry.get(id)!));
  keyOn(canvasSvg(modeler), { key });
}

const route = (modeler: CollaborativeDomainStoryModeler) =>
  (registryOf(modeler).get(FIRST_ACTIVITY) as Connection).waypoints.map(({ x, y }) => ({ x, y }));

describe("the arrow keys on an activity", () => {
  afterEach(() => {
    mounts.unmountAll();
    expect(mounts.reportedErrors()).toEqual([]);
  });

  it("leave a selected activity as the user bent it, without an undo step", async () => {
    const modeler = await bentStory();
    const before = modeler.exportText();
    pressWith(modeler, "ArrowRight", FIRST_ACTIVITY);
    expect(modeler.exportText()).toBe(before);
    expect(modeler.diagram.get<CommandStack>("commandStack").canUndo()).toBe(false);
  });

  it("move a work object beside it and leave its bend", async () => {
    const modeler = await bentStory();
    const ticket = () => (registryOf(modeler).get("shape_ticket") as Shape).x;
    const [x, bends] = [ticket(), route(modeler)];
    pressWith(modeler, "ArrowRight", "shape_ticket", FIRST_ACTIVITY);
    expect(ticket()).toBe(x + 1);
    expect(route(modeler)).toEqual(bends);
  });

  it("move it as a whole with both of its ends", async () => {
    const modeler = await bentStory();
    const activity = registryOf(modeler).get(FIRST_ACTIVITY) as Connection;
    const [ends, bends] = [[activity.source!.id, activity.target!.id], route(modeler)];
    expect(ends).toContain(MOVIEGOER);
    pressWith(modeler, "ArrowDown", ...ends, FIRST_ACTIVITY);
    expect(route(modeler)).toEqual(bends.map(({ x, y }) => ({ x, y: y + 1 })));
  });
});
