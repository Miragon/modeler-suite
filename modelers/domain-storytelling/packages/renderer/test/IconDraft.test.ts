import { ICON_CATALOGUE, STARTER_ICON_SET } from "@miragon/domain-storytelling-schema-model";
import { describe, expect, it } from "vitest";
import { IconDraft } from "../src/story-icons/IconDraft.js";

const OWN = "<svg>own</svg>";
const CATALOGUE_CLOUD = ICON_CATALOGUE.find(({ name }) => name === "Cloud")!.artwork;

function draftOf(
  { used = {}, icons = {} }: { used?: object; icons?: Record<string, string> } = {},
  selected = {
    actor: Object.keys(STARTER_ICON_SET.actors),
    workObject: Object.keys(STARTER_ICON_SET.workObjects),
  },
): IconDraft {
  return new IconDraft({
    name: "default",
    catalog: { ...STARTER_ICON_SET.actors, ...STARTER_ICON_SET.workObjects, ...icons },
    selected,
    used: { actor: [], workObject: [], ...used },
  });
}

const names = (draft: IconDraft, category: "actor" | "workObject") =>
  draft.icons(category).map(({ name }) => name);
const artwork = (draft: IconDraft, category: "actor" | "workObject") =>
  Object.fromEntries(draft.icons(category).map((icon) => [icon.name, icon.artwork]));
const found = (draft: IconDraft, query: string) =>
  draft.search("workObject", query).map(({ name }) => name);

describe("IconDraft", () => {
  it("starts with the story's palette, unchanged", () => {
    const draft = draftOf();
    expect(names(draft, "actor")).toEqual(["Person", "Group", "System"]);
    expect(draft.isChanged()).toBe(false);
    expect(artwork(draft, "actor")).toEqual(STARTER_ICON_SET.actors);
    expect(artwork(draft, "workObject")).toEqual(STARTER_ICON_SET.workObjects);
  });

  it("adds, removes and moves within a category, and knows when all of it is undone", () => {
    const draft = draftOf();
    draft.add("actor", "Truck");
    expect(names(draft, "actor")).toEqual(["Person", "Group", "System", "Truck"]);
    expect(names(draft, "workObject")).not.toContain("Truck");
    expect(draft.isChanged()).toBe(true);
    draft.remove("actor", "Truck");
    expect(draft.isChanged()).toBe(false);

    expect(draft.move("actor", "Person", -1)).toBe(false);
    expect(draft.move("actor", "Person", 1)).toBe(true);
    expect(names(draft, "actor")).toEqual(["Group", "Person", "System"]);
    expect(draft.isChanged()).toBe(true);
    expect(draft.move("actor", "System", 1)).toBe(false);
    draft.move("actor", "Person", -1);
    expect(draft.isChanged()).toBe(false);
  });

  it("keeps the story's own artwork for a name it draws with, also in the other category", () => {
    const draft = draftOf(
      { icons: { Cloud: OWN }, used: { workObject: ["Cloud"] } },
      { actor: [], workObject: [] },
    );
    draft.add("actor", "Cloud");
    expect(artwork(draft, "actor")["Cloud"]).toBe(OWN);
    const elsewhere = draftOf();
    elsewhere.add("actor", "Cloud");
    expect(artwork(elsewhere, "actor")["Cloud"]).toBe(CATALOGUE_CLOUD);
  });

  it("offers the story's own icons again after they were removed", () => {
    const draft = draftOf({ icons: { Crane: OWN } }, { actor: ["Crane"], workObject: [] });
    draft.remove("actor", "Crane");
    expect(names(draft, "actor")).toEqual([]);
    expect(draft.search("actor", "crane")).toEqual([
      { name: "Crane", artwork: OWN, category: "actor", keywords: "" },
    ]);
    draft.add("actor", "Crane");
    expect(draft.isChanged()).toBe(false);
  });

  it("finds by every word of the name or the keywords, hyphens or not, its own category first", () => {
    const draft = draftOf();
    expect(found(draft, "credit card")).toEqual(["Credit-Card"]);
    expect(found(draft, " CREDIT-card ")).toEqual(["Credit-Card"]);
    expect(found(draft, "bank")).toEqual(["Courthouse"]);
    expect(found(draft, "phone")).toEqual(["Call", "Cellphone"]);
    expect(draft.search("actor", "phone").map(({ name }) => name)).toEqual(["Cellphone", "Call"]);
    expect(found(draft, "no such icon")).toEqual([]);
    expect(found(draft, "")).toHaveLength(ICON_CATALOGUE.length);
  });

  it("takes a name once, in either category, in any case and for an icon only an element has", () => {
    const draft = draftOf({ icons: { Crane: OWN }, used: { workObject: ["Crane"] } });
    expect(draft.takenBy("person")).toBe("Person");
    expect(draft.takenBy("FOLDER")).toBe("Folder");
    expect(draft.takenBy("crane")).toBe("Crane");
    expect(draft.takenBy("Truck")).toBeUndefined();
    draft.addOwn("actor", "Truck", OWN);
    expect(draft.takenBy("truck")).toBe("Truck");
    expect(artwork(draft, "actor")["Truck"]).toBe(OWN);
  });

  it("leaves the name of an element without artwork free, so the user can give it its icon", () => {
    const draft = draftOf({ used: { actor: ["Robot-X"] } });
    expect(draft.takenBy("Robot-X")).toBeUndefined();
    draft.addOwn("actor", "Robot-X", OWN);
    expect(draft.takenBy("robot-x")).toBe("Robot-X");
    expect(draft.isUsed("actor", "Robot-X")).toBe(true);
  });

  it("sees new artwork under the name of an icon that was removed", () => {
    const draft = draftOf();
    draft.remove("actor", "System");
    draft.addOwn("actor", "System", OWN);
    expect(draft.isChanged()).toBe(true);
  });

  it("holds names every object inherits as names like any other", () => {
    const draft = draftOf({}, { actor: ["toString"], workObject: [] });
    expect(names(draft, "actor")).toEqual([]);
    draft.addOwn("actor", "__proto__", OWN);
    expect(Object.entries(artwork(draft, "actor"))).toEqual([["__proto__", OWN]]);
  });
});
