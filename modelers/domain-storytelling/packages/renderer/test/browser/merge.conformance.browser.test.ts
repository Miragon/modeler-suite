import { isMergeConflict } from "@miragon/modeler-api";
import { registerMergeConformance } from "@miragon/modeler-api/conformance";
import { afterEach, describe, expect, it } from "vitest";
import { mergeDomainStoryText } from "../../src/index.js";
import { STARTER_ICON_SET } from "@miragon/domain-storytelling-schema-model";
import { DISJOINT_MERGES, MERGE_BASE, MERGE_FIXTURES } from "./support/merge-fixtures.js";
import { mounts } from "./support/mount.js";

describe("mergeDomainStoryText", () => {
  afterEach(() => {
    mounts.unmountAll();
    expect(mounts.reportedErrors()).toEqual([]);
  });

  registerMergeConformance(mergeDomainStoryText, MERGE_FIXTURES, it);

  it.each(DISJOINT_MERGES.map((fixture) => [fixture.name, fixture.merged] as const))(
    "writes a text the modeler imports and exports unchanged: %s",
    async (_name, merged) => {
      const modeler = mounts.modeler();
      await modeler.importText(merged);
      expect(modeler.exportText()).toBe(merged);
    },
  );

  it.each([[""], [" \n"]])(
    "conflicts on a blank side %j, which only the modeler's import reads as the empty story",
    (blank) => {
      const conflictOf = (attempt: () => string): unknown => {
        try {
          attempt();
        } catch (error) {
          return error;
        }
        return undefined;
      };
      expect(
        isMergeConflict(conflictOf(() => mergeDomainStoryText(MERGE_BASE, blank, MERGE_BASE))),
      ).toBe(true);
      expect(
        isMergeConflict(conflictOf(() => mergeDomainStoryText(MERGE_BASE, MERGE_BASE, blank))),
      ).toBe(true);
    },
  );

  // Miragon/egon-core#396, fixed in 0.6.0: the merge took an activity's `parent` for a reference
  // that must resolve, which the import never does, and conflicted on a text neither side touched.
  it("merges a canonical text whose activity names a group that is gone (M1)", async () => {
    const storyTitled = (title: string) =>
      JSON.stringify({
        iconSet: STARTER_ICON_SET,
        domainStory: {
          businessObjects: [
            { id: "shape_a", type: "domainStory:actorPerson", name: "", x: 0, y: 0 },
            { id: "shape_w", type: "domainStory:workObjectDocument", name: "", x: 300, y: 0 },
            {
              id: "connection_1",
              type: "domainStory:activity",
              name: "",
              number: 1,
              source: "shape_a",
              target: "shape_w",
              parent: "shape_gone",
              waypoints: [
                { x: 38, y: 38 },
                { x: 338, y: 38 },
              ],
            },
          ],
          title,
          description: "",
          version: "4.0.0",
        },
      });
    const modeler = mounts.modeler();
    await modeler.importText(storyTitled("Before"));
    const base = modeler.exportText();
    await modeler.importText(storyTitled("After"));
    const draft = modeler.exportText();
    expect(base).toContain('"parent": "shape_gone"');
    expect(mergeDomainStoryText(base, base, draft)).toBe(draft);
  });

  // egon-core 0.6.0 names a conflicting field by its JSON Pointer, an element by its id.
  it("names a conflicting field by its JSON Pointer", () => {
    const twoTitles = MERGE_FIXTURES.conflicting.find(
      ({ name }) => name === "two different titles",
    );
    let conflict: unknown;
    try {
      mergeDomainStoryText(MERGE_BASE, twoTitles!.external, twoTitles!.draft);
    } catch (error) {
      conflict = error;
    }
    expect(isMergeConflict(conflict)).toBe(true);
    expect((conflict as { conflictingIds: readonly string[] }).conflictingIds).toEqual([
      "/domainStory/title",
    ]);
  });

  // egon-core 0.6.0: two conflicts never share one name, so a key that spells a field's path does not.
  it("names a conflicting envelope key that spells the title's path apart from the title", () => {
    const titleKey = MERGE_FIXTURES.conflicting.find(({ name }) =>
      name.startsWith("two different titles and two values"),
    );
    let conflict: unknown;
    try {
      mergeDomainStoryText(MERGE_BASE, titleKey!.external, titleKey!.draft);
    } catch (error) {
      conflict = error;
    }
    expect(isMergeConflict(conflict)).toBe(true);
    expect((conflict as { conflictingIds: readonly string[] }).conflictingIds).toEqual([
      "/domainStory.title",
      "/domainStory/title",
    ]);
  });
});
