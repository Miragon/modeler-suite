import { EXAMPLE_DOCUMENT, STORY_SCOPE_FIELDS } from "@miragon/domain-storytelling-schema-model";
import { DomainPurity, Granularity_Goal, Granularity_Grain, PointInTime } from "egon-core";
import { afterEach, describe, expect, it } from "vitest";
import legacyStory from "./fixtures/legacy/dst_export_version_2_2_0.egn?raw";
import { mounts } from "./support/mount.js";

/**
 * Drift guard for what "Story properties…" takes of egon-core beside its API (egon-core#507): the
 * internal service `domainStoryPropertiesService`, by its name and its methods, and the values of
 * the scope. A release that renames one fails here before a user loses a change.
 */
describe("story-properties.sync: egon-core's internals behind the story's properties", () => {
  afterEach(() => mounts.unmountAll());

  it("has the service domainStoryPropertiesService with the methods the suite calls", () => {
    const service = mounts
      .modeler()
      .diagram.get<Record<string, unknown>>("domainStoryPropertiesService", false);
    expect(service, "egon-core no longer has domainStoryPropertiesService").toBeDefined();
    for (const method of [
      "getTitle",
      "getDescription",
      "getScope",
      "getVersion",
      "getUnknownFields",
      "setProperties",
    ])
      expect(service![method], `domainStoryPropertiesService.${method}`).toBeTypeOf("function");
  });

  it("writes into the export what setProperties takes, in the order the suite passes it", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    modeler.diagram
      .get<{ setProperties(...values: unknown[]): void }>("domainStoryPropertiesService")
      .setProperties("a title", "a description", { pointInTime: "to-be" }, "4.0.0", {
        envelope: { origin: "a test" },
        domainStory: {},
        scope: { audience: "newcomers" },
        iconSet: {},
      });
    expect(JSON.parse(modeler.exportText())).toMatchObject({
      origin: "a test",
      domainStory: {
        title: "a title",
        description: "a description",
        scope: { pointInTime: "to-be", audience: "newcomers" },
      },
    });
  });

  it("keeps the version a story was imported with through a change and its undo", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(legacyStory);
    const { diagram } = modeler;
    const version = () =>
      diagram.get<{ getVersion(): string }>("domainStoryPropertiesService").getVersion();
    const imported = version();
    expect(imported).toBe("2.2.0");
    diagram
      .get<{ update(properties: unknown): void }>("storyPropertiesModeling")
      .update({ title: "T", description: "", scope: {} });
    expect(version()).toBe(imported);
    diagram.get<{ undo(): void }>("commandStack").undo();
    expect(version()).toBe(imported);
  });

  it("offers the scope values egon-core names, each once", () => {
    const offered = Object.fromEntries(
      STORY_SCOPE_FIELDS.map(({ name, groups }) => [
        name,
        groups.map(({ choices }) => choices.map(({ value }) => value).sort()),
      ]),
    );
    const named = (values: Record<string, string>) => Object.values(values).sort();
    expect(offered).toEqual({
      granularity: [named(Granularity_Grain), named(Granularity_Goal)],
      pointInTime: [named(PointInTime)],
      domainPurity: [named(DomainPurity)],
    });
  });
});
