import type CommandStack from "diagram-js/lib/command/CommandStack";
import { EXAMPLE_DOCUMENT } from "@miragon/domain-storytelling-schema-model";
import { afterEach, describe, expect, it } from "vitest";
import type { CollaborativeDomainStoryModeler, StoryProperties } from "../../src/index.js";
import { mounts } from "./support/mount.js";
import { PropertiesStory } from "./support/story-properties.js";

/** The service as the dialog calls it. */
interface Modeling {
  read(): StoryProperties;
  update(properties: StoryProperties): void;
}

const NEXT: StoryProperties = {
  title: "Buying a ticket online",
  description: "Without a cashier.\nThe website does it.",
  scope: { granularity: "sea-level", pointInTime: "to-be" },
};

function modelingOf(modeler: CollaborativeDomainStoryModeler): Modeling {
  return modeler.diagram.get<Modeling>("storyPropertiesModeling");
}

function commandStackOf(modeler: CollaborativeDomainStoryModeler): CommandStack {
  return modeler.diagram.get<CommandStack>("commandStack");
}

async function opened(text: string): Promise<CollaborativeDomainStoryModeler> {
  const modeler = mounts.modeler();
  await modeler.importText(text);
  return modeler;
}

describe("the story's properties", () => {
  afterEach(() => {
    mounts.unmountAll();
    expect(mounts.reportedErrors()).toEqual([]);
  });

  it("change in one undo step and one content change, which undo takes back to the byte", async () => {
    const modeler = await opened(EXAMPLE_DOCUMENT);
    const texts: string[] = [];
    modeler.onContentChanged(() => texts.push(modeler.exportText()));

    modelingOf(modeler).update(NEXT);
    const changed = modeler.exportText();
    expect(new PropertiesStory(changed).stated()).toEqual(NEXT);
    expect(modeler.storyProperties()).toEqual(NEXT);
    expect(texts).toEqual([changed]);

    const commandStack = commandStackOf(modeler);
    commandStack.undo();
    expect(modeler.exportText()).toBe(EXAMPLE_DOCUMENT);
    expect(commandStack.canUndo()).toBe(false);
    commandStack.redo();
    expect(modeler.exportText()).toBe(changed);
    expect(texts).toEqual([changed, EXAMPLE_DOCUMENT, changed]);
  });

  it("add no step and no content change when nothing differs", async () => {
    const modeler = await opened(EXAMPLE_DOCUMENT);
    let changes = 0;
    modeler.onContentChanged(() => (changes += 1));
    const modeling = modelingOf(modeler);
    modeling.update(modeling.read());
    modeling.update({ ...modeling.read(), scope: { ...modeling.read().scope } });
    expect(commandStackOf(modeler).canUndo()).toBe(false);
    expect(changes).toBe(0);
  });

  it("leave the fields egon-core does not know as they are, also in a scope without a value", async () => {
    const modeler = await opened(
      PropertiesStory.withChange((story) => {
        story["reviewedBy"] = "Lena";
        story.scope = { ...story.scope, audience: "newcomers" };
      }),
    );
    const before = modeler.exportText();
    modelingOf(modeler).update({ title: "T", description: "", scope: {} });

    const after = JSON.parse(modeler.exportText()) as { domainStory: Record<string, unknown> };
    expect(after.domainStory).toMatchObject({ title: "T", reviewedBy: "Lena" });
    expect(after.domainStory["scope"]).toEqual({ audience: "newcomers" });
    commandStackOf(modeler).undo();
    expect(modeler.exportText()).toBe(before);
  });

  it("leave no scope behind once its last value goes, and undo brings the scope back", async () => {
    const modeler = await opened(EXAMPLE_DOCUMENT);
    modelingOf(modeler).update({ ...modeler.storyProperties(), scope: {} });
    expect(new PropertiesStory(modeler.exportText()).stated()).not.toHaveProperty("scope");
    commandStackOf(modeler).undo();
    expect(modeler.exportText()).toBe(EXAMPLE_DOCUMENT);
  });

  it("add no scope to a story without one, and keep an empty one, when the title changes", async () => {
    const without = await opened(PropertiesStory.withChange((story) => delete story.scope));
    modelingOf(without).update({ ...without.storyProperties(), title: "T" });
    expect(new PropertiesStory(without.exportText()).stated()).not.toHaveProperty("scope");

    const empty = await opened(PropertiesStory.withChange((story) => (story.scope = {})));
    modelingOf(empty).update({ ...empty.storyProperties(), title: "T" });
    expect(new PropertiesStory(empty.exportText()).stated().scope).toEqual({});
  });

  it("change nothing on a read-only story, whoever asks", async () => {
    const modeler = await opened(EXAMPLE_DOCUMENT);
    modeler.setReadOnly(true);
    expect(() => modelingOf(modeler).update(NEXT)).toThrow(/read-only/);
    expect(modeler.exportText()).toBe(EXAMPLE_DOCUMENT);
  });
});
