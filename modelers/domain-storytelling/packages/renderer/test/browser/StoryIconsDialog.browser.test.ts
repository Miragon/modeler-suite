import {
  EMPTY_DOCUMENT,
  EXAMPLE_DOCUMENT,
  ICON_CATALOGUE,
  type EgnIconSet,
} from "@miragon/domain-storytelling-schema-model";
import type CommandStack from "diagram-js/lib/command/CommandStack";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type Selection from "diagram-js/lib/features/selection/Selection";
import { afterEach, describe, expect, it } from "vitest";
import type { CollaborativeDomainStoryModeler } from "../../src/index.js";
import { TestDialogChrome } from "./support/dialog-chrome.js";
import { IconsDialog } from "./support/icons-dialog.js";
import { canvasSvg, mounts } from "./support/mount.js";

const chrome = new TestDialogChrome();
const dialog = new IconsDialog(chrome);
const ACTORS = ["Person", "Group", "System"];
/** One actor, whose icon the file lacks, as egon.io wrote stories before they had an icon set. */
const WITHOUT_ICON_SET = JSON.stringify({
  domainStory: {
    businessObjects: [{ id: "a", type: "domainStory:actorPerson", name: "Anna", x: 100, y: 100 }],
  },
});
const WORK_OBJECTS = ["Document", "Folder", "Call", "Email", "Conversation", "Info"];

async function openedOn(text: string): Promise<CollaborativeDomainStoryModeler> {
  const modeler = mounts.modeler();
  await modeler.importText(text);
  modeler.showStoryIcons(chrome);
  return modeler;
}

const iconSetOf = (modeler: CollaborativeDomainStoryModeler): EgnIconSet =>
  (JSON.parse(modeler.exportText()) as { iconSet: EgnIconSet }).iconSet;

function changesOf(modeler: CollaborativeDomainStoryModeler): () => number {
  let changes = 0;
  modeler.onContentChanged(() => (changes += 1));
  return () => changes;
}

describe("the Icons dialog", () => {
  afterEach(() => {
    chrome.removeAll();
    mounts.unmountAll();
    expect(mounts.reportedErrors()).toEqual([]);
  });

  it("shows the story's actors and work objects in the palette's order, and which are in use", async () => {
    await openedOn(EXAMPLE_DOCUMENT);
    expect(dialog.rows()).toEqual(ACTORS);
    const used = () =>
      [...dialog.body.querySelectorAll(".story-icon-row")]
        .filter((row) => row.textContent.includes("In use"))
        .map((row) => row.querySelector(".story-icon-name")!.textContent);
    expect(used()).toEqual(["Person"]);
    dialog.choose("workObject");
    expect(dialog.rows()).toEqual(WORK_OBJECTS);
    expect(used()).toEqual(["Document"]);
  });

  it("applies the whole draft as one content change, and the palette offers it at once", async () => {
    const modeler = await openedOn(EMPTY_DOCUMENT);
    const changes = changesOf(modeler);
    dialog.button("Factory").click();
    dialog.button("Remove Group").click();
    dialog.button("Move Factory up").click();
    dialog.choose("workObject");
    dialog.button("Truck").click();
    expect(changes()).toBe(0);
    expect(modeler.exportText()).toBe(EMPTY_DOCUMENT);
    chrome.press("Apply");

    expect(chrome.open()).toEqual([]);
    expect(changes()).toBe(1);
    const { name, actors, workObjects } = iconSetOf(modeler);
    expect(name).toBe("default");
    expect(Object.keys(actors)).toEqual(["Person", "Factory", "System"]);
    expect(Object.keys(workObjects)).toEqual([...WORK_OBJECTS, "Truck"]);
    expect(actors["Factory"]).toBe(ICON_CATALOGUE.find((icon) => icon.name === "Factory")!.artwork);
    expect(IconsDialog.paletteOf(modeler)).toEqual([
      ...["Person", "Factory", "System"],
      ...[...WORK_OBJECTS, "Truck"],
    ]);
    expect(modeler.diagram.get<CommandStack>("commandStack").canUndo()).toBe(false);
  });

  // egon-core gives a set loaded at once to every story without one that comes later (ADR ICO-7).
  it("keeps the icons in the story they were added to, also where a later one has no icon set", async () => {
    const modeler = await openedOn(EXAMPLE_DOCUMENT);
    await dialog.chooseFile(IconsDialog.svgFile("Secret.svg"));
    chrome.press("Apply");
    expect(IconsDialog.paletteOf(modeler)).toContain("Secret");

    await modeler.importText(
      JSON.stringify([
        { id: "a", type: "domainStory:actorPerson", x: 100, y: 100 },
        { version: "0.5.0" },
      ]),
    );
    expect(IconsDialog.paletteOf(modeler)).toEqual([]);
    expect(modeler.exportText()).not.toContain("Secret");
  });

  it("is taken back by an import of the text before, as VS Code's undo does it", async () => {
    const modeler = await openedOn(WITHOUT_ICON_SET);
    const before = modeler.exportText();
    await dialog.chooseFile(IconsDialog.svgFile("Secret.svg"));
    chrome.press("Apply");
    expect(modeler.exportText()).toContain("Secret");
    await modeler.importText(WITHOUT_ICON_SET);
    expect(modeler.exportText()).toBe(before);
  });

  it("draws an element that had no artwork as soon as its icon is in the palette", async () => {
    const modeler = await openedOn(WITHOUT_ICON_SET);
    const drawn = () =>
      modeler.diagram.container.querySelectorAll('[data-element-id="a"] .djs-visual path').length;
    expect(drawn()).toBe(0);
    dialog.button("Person").click();
    chrome.press("Apply");
    expect(drawn()).toBeGreaterThan(0);
  });

  it("takes the user's own artwork for a name the story uses without any", async () => {
    const modeler = await openedOn(WITHOUT_ICON_SET.replace("actorPerson", "actorRobotX"));
    await dialog.chooseFile(IconsDialog.svgFile("RobotX.svg"));
    dialog.button("Add icon").click();
    expect(dialog.problem()).toBe("");
    expect(dialog.rows()).toEqual(["RobotX"]);
    chrome.press("Apply");
    expect(iconSetOf(modeler).actors["RobotX"]).toContain("M12 3 2 21h20z");
    expect(
      modeler.diagram.container.querySelector('[data-element-id="a"] .djs-visual path'),
    ).not.toBeNull();
  });

  it("offers a new icon at once in an open context pad and in Change icon", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    const shape = modeler.diagram.get<ElementRegistry>("elementRegistry").get("shape_ticket")!;
    modeler.diagram.get<Selection>("selection").select(shape);
    modeler.showStoryIcons(chrome);
    dialog.choose("workObject");
    dialog.button("Truck").click();
    chrome.press("Apply");

    const pad = modeler.diagram.container.querySelector(".djs-context-pad.open")!;
    expect(pad.querySelector('[class*="egon-icon-Truck"]')).not.toBeNull();
    modeler.diagram
      .get<{ open(target: object, id: string, position: object): void }>("popupMenu")
      .open(shape, "ds-replace", { x: 10, y: 10 });
    await expect
      .poll(() => modeler.diagram.container.querySelector(".djs-popup")?.textContent)
      .toContain("Truck");
  });

  it("changes nothing on Cancel, and nothing on Apply without a change", async () => {
    const modeler = await openedOn(EXAMPLE_DOCUMENT);
    const changes = changesOf(modeler);
    dialog.button("Remove Group").click();
    chrome.press("Cancel");
    modeler.showStoryIcons(chrome);
    expect(dialog.rows()).toEqual(ACTORS);
    chrome.press("Apply");
    expect(modeler.exportText()).toBe(EXAMPLE_DOCUMENT);
    expect(changes()).toBe(0);
  });

  it("takes an icon in use out of the palette and leaves it on the canvas and in the file", async () => {
    const modeler = await openedOn(EXAMPLE_DOCUMENT);
    expect(dialog.body.textContent).toContain("Icons in use stay on the canvas");
    const drawn = () =>
      modeler.diagram.container.querySelector('[data-element-id="shape_cashier"] path')?.outerHTML;
    const before = drawn();
    expect(before).toBeDefined();
    dialog.button("Remove Person").click();
    chrome.press("Apply");
    expect(IconsDialog.paletteOf(modeler)).not.toContain("Person");
    expect(drawn()).toBe(before);
    expect(Object.keys(iconSetOf(modeler).actors)).toEqual(["Group", "System", "Person"]);

    modeler.showStoryIcons(chrome);
    expect(dialog.rows()).toEqual(["Group", "System"]);
    dialog.button("Person").click();
    dialog.button("Move Person up").click();
    dialog.button("Move Person up").click();
    chrome.press("Apply");
    expect(modeler.exportText()).toBe(EXAMPLE_DOCUMENT);
  });

  it("keeps the focus where the keyboard goes on: on the moved row, the next one, then the choice", async () => {
    await openedOn(EMPTY_DOCUMENT);
    const focused = () => document.activeElement?.getAttribute("aria-label");
    dialog.button("Move Person down").focus();
    dialog.button("Move Person down").click();
    expect(dialog.rows()).toEqual(["Group", "Person", "System"]);
    expect(focused()).toBe("Move Person down");
    expect(dialog.said()).toContain("Person is now 2 of 3.");
    dialog.button("Move Person down").click();
    expect(focused()).toBe("Move Person down");
    expect(document.activeElement!.getAttribute("aria-disabled")).toBe("true");
    dialog.button("Move Person down").click();
    expect(dialog.rows()).toEqual(["Group", "System", "Person"]);

    dialog.button("Remove Group").click();
    expect(focused()).toBe("Remove System");
    dialog.button("Remove Person").click();
    expect(focused()).toBe("Remove System");
    dialog.button("Remove System").click();
    expect(document.activeElement).toBe(dialog.body.querySelector("input:checked"));
    expect(dialog.body.textContent).toContain("No icons yet.");
  });

  it("searches the catalogue, says how many it found and toggles without losing the focus", async () => {
    await openedOn(EMPTY_DOCUMENT);
    expect(dialog.said()).toContain(`${ICON_CATALOGUE.length} icons`);
    expect(Object.entries(dialog.offers()).filter(([, isIn]) => isIn)).toEqual(
      ACTORS.map((name) => [name, true]),
    );
    dialog.search("shop");
    expect(dialog.offers()).toEqual({ Store: false, Shopping: false });
    expect(dialog.said()).toContain("2 icons match");
    dialog.search("store shop");
    expect(dialog.offers()).toEqual({ Store: false });
    expect(dialog.said()).toContain("1 icon matches");
    const store = dialog.button("Store");
    store.focus();
    store.click();
    expect(document.activeElement).toBe(store);
    expect(dialog.offers()).toEqual({ Store: true });
    expect(dialog.said()).toContain("Store added to actors.");
    store.click();
    expect(dialog.rows()).toEqual(ACTORS);
    dialog.search("zzz");
    expect(dialog.offers()).toEqual({});
    expect(dialog.said()).toContain("No icon matches “zzz”. Add your own below.");
  });

  it("applies nothing on Enter in the search", async () => {
    await openedOn(EMPTY_DOCUMENT);
    const field = chrome.control<HTMLInputElement>("Add icons");
    const enter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    expect(field.dispatchEvent(enter)).toBe(false);
  });

  it("adds the user's own SVG under a name, shows it as the canvas draws it, and draws with it", async () => {
    const modeler = await openedOn(EMPTY_DOCUMENT);
    await dialog.chooseFile(IconsDialog.svgFile("Loading bay.svg"));
    const name = chrome.control<HTMLInputElement>("Name");
    expect(name.value).toBe("Loading-bay");
    expect(document.activeElement).toBe(name);
    expect(decodeURIComponent(dialog.preview()!.src)).toContain('fill="rgb(');
    dialog.button("Add icon").click();
    expect(dialog.rows()).toEqual([...ACTORS, "Loading-bay"]);
    expect(dialog.preview()).toBeNull();
    expect(name.value).toBe("");
    chrome.press("Apply");
    expect(iconSetOf(modeler).actors["Loading-bay"]).toContain("M12 3 2 21h20z");
    expect(IconsDialog.paletteOf(modeler)).toContain("Loading-bay");
  });

  it("refuses an own icon without a file, a name or with one that is taken, and stays open", async () => {
    const modeler = await openedOn(EMPTY_DOCUMENT);
    dialog.button("Add icon").click();
    expect(dialog.problem()).toBe("Choose an SVG file first.");
    await dialog.chooseFile(IconsDialog.svgFile("logo.png", "x", "image/png"));
    expect(dialog.problem()).toMatch(/no SVG file/);
    expect(dialog.preview()).toBeNull();

    await dialog.chooseFile(IconsDialog.svgFile("folder.svg"));
    expect(dialog.problem()).toBe("");
    chrome.press("Apply");
    expect(chrome.open()).toHaveLength(1);
    expect(dialog.problem()).toBe("The story already has an icon “Folder”. Choose another name.");
    const name = chrome.control<HTMLInputElement>("Name");
    expect(name.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(name.getAttribute("aria-describedby")!)!.textContent).toBe(
      dialog.problem(),
    );
    name.value = "Archive";
    name.dispatchEvent(new Event("input"));
    expect(name.hasAttribute("aria-invalid")).toBe(false);
    chrome.press("Apply");
    expect(chrome.open()).toEqual([]);
    expect(Object.keys(iconSetOf(modeler).actors)).toContain("Archive");
  });

  it("names its controls and starts on the choice between actors and work objects", async () => {
    await openedOn(EMPTY_DOCUMENT);
    const choice = dialog.body.querySelector<HTMLInputElement>("input:checked")!;
    expect(choice.autofocus).toBe(true);
    expect(choice.labels![0]!.textContent).toBe("Actors 3");
    for (const button of dialog.body.querySelectorAll("button"))
      expect(button.getAttribute("aria-label") ?? button.textContent).not.toBe("");
    dialog.button("Person").click();
    expect(choice.labels![0]!.textContent).toBe("Actors 2");
  });

  it("closes on an import and on the lock, and opens on no read-only story", async () => {
    const modeler = await openedOn(EXAMPLE_DOCUMENT);
    await modeler.importText(EMPTY_DOCUMENT);
    expect(chrome.open()).toEqual([]);
    modeler.showStoryIcons(chrome);
    modeler.setReadOnly(true);
    expect(chrome.open()).toEqual([]);
    modeler.showStoryIcons(chrome);
    expect(chrome.open()).toEqual([]);

    const viewer = mounts.viewer();
    await viewer.importText(EXAMPLE_DOCUMENT);
    viewer.showStoryIcons(chrome);
    expect(chrome.open()).toEqual([]);
  });

  it("shows an icon the story holds as a picture, and leaves it as it is", async () => {
    const picture = "data:image/png;base64,iVBORw0KGgo=";
    const modeler = mounts.modeler();
    await modeler.importText(EMPTY_DOCUMENT);
    const { actors, workObjects } = modeler.extensions.getIcons();
    modeler.extensions.loadIcons({ actors: { ...actors, Photo: picture }, workObjects });
    modeler.showStoryIcons(chrome);
    const glyph = dialog.body.querySelector<HTMLElement>(
      ".story-icon-row:last-child .story-icon-glyph",
    )!;
    expect(glyph.style.getPropertyValue("mask-image")).toBe(`url("${picture}")`);
    dialog.button("Remove Group").click();
    chrome.press("Apply");
    expect(iconSetOf(modeler).actors["Photo"]).toBe(picture);
  });

  it("hands the focus to the canvas when the control that opened it is gone", async () => {
    const modeler = await openedOn(EMPTY_DOCUMENT);
    chrome.press("Cancel");
    expect(document.activeElement).toBe(canvasSvg(modeler));
  });
});
