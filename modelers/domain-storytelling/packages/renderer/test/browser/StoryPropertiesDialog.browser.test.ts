import type CommandStack from "diagram-js/lib/command/CommandStack";
import { EXAMPLE_DOCUMENT } from "@miragon/domain-storytelling-schema-model";
import { afterEach, describe, expect, it } from "vitest";
import type { CollaborativeDomainStoryModeler } from "../../src/index.js";
import { TestDialogChrome } from "./support/dialog-chrome.js";
import { canvasSvg, mounts } from "./support/mount.js";
import { PropertiesStory } from "./support/story-properties.js";

const chrome = new TestDialogChrome();

async function openedOn(text: string): Promise<CollaborativeDomainStoryModeler> {
  const modeler = mounts.modeler();
  await modeler.importText(text);
  modeler.showStoryProperties(chrome);
  return modeler;
}

function canUndo(modeler: CollaborativeDomainStoryModeler): boolean {
  return modeler.diagram.get<CommandStack>("commandStack").canUndo();
}

const input = (label: string) => chrome.control<HTMLInputElement>(label);
const select = (label: string) => chrome.control<HTMLSelectElement>(label);

describe("the Story properties dialog", () => {
  afterEach(() => {
    chrome.removeAll();
    mounts.unmountAll();
    expect(mounts.reportedErrors()).toEqual([]);
  });

  it("shows the story's title, description and scope", async () => {
    await openedOn(EXAMPLE_DOCUMENT);
    const { title, description } = new PropertiesStory(EXAMPLE_DOCUMENT).stated();
    expect(input("Title").value).toBe(title);
    expect(input("Description").value).toBe(description);
    expect(input("Description")).toBeInstanceOf(HTMLTextAreaElement);
    expect(select("Granularity").selectedOptions[0]!.text).toBe("Fine-grained");
    expect(select("Point in time").selectedOptions[0]!.text).toBe("As is");
    expect(select("Domain purity").selectedOptions[0]!.text).toBe("Pure");
  });

  it("applies every field at once, None for a value the story leaves open", async () => {
    const modeler = await openedOn(EXAMPLE_DOCUMENT);
    input("Title").value = "  Buying online ";
    input("Description").value = "One line.\nAnother.";
    select("Granularity").value = "kite-level";
    select("Point in time").value = "";
    chrome.press("Apply");

    expect(chrome.open()).toEqual([]);
    expect(new PropertiesStory(modeler.exportText()).stated()).toEqual({
      title: "Buying online",
      description: "One line.\nAnother.",
      scope: { granularity: "kite-level", domainPurity: "pure" },
    });
    modeler.diagram.get<CommandStack>("commandStack").undo();
    expect(modeler.exportText()).toBe(EXAMPLE_DOCUMENT);
    expect(canUndo(modeler)).toBe(false);
  });

  it("changes nothing on Cancel, and nothing on Apply without a change", async () => {
    const modeler = await openedOn(EXAMPLE_DOCUMENT);
    input("Title").value = "Another";
    chrome.press("Cancel");
    expect(chrome.open()).toEqual([]);
    modeler.showStoryProperties(chrome);
    chrome.press("Apply");
    expect(modeler.exportText()).toBe(EXAMPLE_DOCUMENT);
    expect(canUndo(modeler)).toBe(false);
  });

  it("keeps what a field cannot show as the file holds it, until the user changes that field", async () => {
    const stored = PropertiesStory.withChange((story) => {
      story.title = "Two\nlines";
      story.description = "One\r\nTwo\r\n";
      story.scope = { granularity: "galaxy-level", pointInTime: "as-is" };
    });
    const modeler = await openedOn(stored);
    const before = modeler.exportText();
    expect(input("Title").value).toBe("Two lines");
    expect(select("Granularity").selectedOptions[0]!.text).toBe("galaxy-level");
    chrome.press("Apply");
    expect(modeler.exportText()).toBe(before);
    expect(canUndo(modeler)).toBe(false);

    modeler.showStoryProperties(chrome);
    select("Point in time").value = "to-be";
    chrome.press("Apply");
    expect(new PropertiesStory(modeler.exportText()).stated()).toEqual({
      title: "Two\nlines",
      description: "One\r\nTwo\r\n",
      scope: { granularity: "galaxy-level", pointInTime: "to-be" },
    });
  });

  it("hands the focus to the canvas when the control that opened it is gone", async () => {
    const modeler = await openedOn(EXAMPLE_DOCUMENT);
    chrome.press("Cancel");
    expect(document.activeElement).toBe(canvasSvg(modeler));
  });
});
