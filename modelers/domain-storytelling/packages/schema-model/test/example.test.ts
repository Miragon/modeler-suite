import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CinemaTicketExample,
  EGN_VERSION,
  EMPTY_DOCUMENT,
  EXAMPLE_DOCUMENT,
  STARTER_ICON_SET,
  documentProblems,
  newModelText,
} from "../src/index.js";

interface Element {
  id: string;
  type: string;
  [field: string]: unknown;
}

const exampleDocument = JSON.parse(EXAMPLE_DOCUMENT) as {
  iconSet: unknown;
  domainStory: { businessObjects: Element[]; title: string; version: string };
};
const elements = exampleDocument.domainStory.businessObjects;

/** egon-core's element fields, in the order its canonical writer writes them. */
const ELEMENT_FIELD_ORDER = [
  "id",
  "type",
  "name",
  "text",
  "number",
  "multipleNumberAllowed",
  "source",
  "target",
  "waypoints",
  "x",
  "y",
  "width",
  "height",
  "pickedColor",
  "parent",
];

function byCodePoint(left: string, right: string): number {
  const leftPoints = [...left];
  const rightPoints = [...right];
  for (let index = 0; index < Math.min(leftPoints.length, rightPoints.length); index++) {
    const difference = leftPoints[index]!.codePointAt(0)! - rightPoints[index]!.codePointAt(0)!;
    if (difference !== 0) return difference;
  }
  return leftPoints.length - rightPoints.length;
}

describe("EXAMPLE_DOCUMENT", () => {
  it("is in the canonical layout", () => {
    expect(EXAMPLE_DOCUMENT).toBe(`${JSON.stringify(JSON.parse(EXAMPLE_DOCUMENT), null, 2)}\n`);
  });

  it("lists the elements by id in code-point order, each with its fields in the writer's order", () => {
    const ids = elements.map((element) => element.id);
    expect(ids).toEqual([...ids].sort(byCodePoint));
    for (const element of elements) {
      const fields = Object.keys(element);
      expect(fields).toEqual(ELEMENT_FIELD_ORDER.filter((field) => fields.includes(field)));
    }
  });

  it("draws with the starter icons only, so its palette is a new story's", () => {
    expect(exampleDocument.iconSet).toEqual(STARTER_ICON_SET);
    const iconTypes = elements
      .map((element) => element.type)
      .filter((type) => /^domainStory:(actor|workObject)/.test(type));
    expect(new Set(iconTypes)).toEqual(
      new Set(["domainStory:actorPerson", "domainStory:workObjectDocument"]),
    );
  });

  it("numbers the activities that start a sentence and connects only elements it has", () => {
    const ids = new Set(elements.map((element) => element.id));
    const activities = elements.filter((element) => element.type === "domainStory:activity");
    expect(activities.map((activity) => activity["number"]).filter(Boolean)).toEqual([1, 2]);
    for (const edge of elements.filter((element) => "source" in element)) {
      expect(ids.has(edge["source"] as string)).toBe(true);
      expect(ids.has(edge["target"] as string)).toBe(true);
    }
  });

  it("opens without a finding", () => {
    expect(documentProblems(EXAMPLE_DOCUMENT)).toEqual([]);
  });

  it("is the file in example/, byte for byte", () => {
    const file = readFileSync(
      new URL("../../../example/buying-a-cinema-ticket.egn", import.meta.url),
      "utf8",
    );
    expect(file).toBe(EXAMPLE_DOCUMENT);
  });
});

interface Story {
  iconSet: { name: string; actors: Record<string, string>; workObjects: Record<string, string> };
  domainStory: { businessObjects: unknown[]; title: string; [key: string]: unknown };
  [key: string]: unknown;
}

const read = (text: string): Story => JSON.parse(text) as Story;
const example = read(EXAMPLE_DOCUMENT);
const withExampleInserted = (text: string): string =>
  new CinemaTicketExample(text).withExampleInserted();

describe("CinemaTicketExample", () => {
  it("ships the cinema ticket story and a new story, both opening without a finding", () => {
    expect(example.domainStory.title).toBe("Buying a cinema ticket");
    expect(example.domainStory.businessObjects.length).toBeGreaterThan(0);
    expect(read(EMPTY_DOCUMENT)).toMatchObject({
      iconSet: STARTER_ICON_SET,
      domainStory: { businessObjects: [], version: EGN_VERSION },
    });
    expect(documentProblems(EXAMPLE_DOCUMENT)).toEqual([]);
    expect(documentProblems(EMPTY_DOCUMENT)).toEqual([]);
  });

  it("writes the example in the layout egon-core writes, so the inserted text is canonical", () => {
    expect(`${JSON.stringify(example, null, 2)}\n`).toBe(EXAMPLE_DOCUMENT);
  });

  it("inserts the example into an empty story and keeps its title and unknown keys", () => {
    const text = newModelText("Mine").replace('"iconSet": {', '"x-owner": "me",\n  "iconSet": {');
    const inserted = read(withExampleInserted(text));

    expect(inserted["x-owner"]).toBe("me");
    expect(inserted.domainStory.title).toBe("Mine");
    expect(inserted.domainStory.businessObjects).toEqual(example.domainStory.businessObjects);
    expect(documentProblems(withExampleInserted(text))).toEqual([]);
  });

  it("turns a new story with the example's title into the example, but for its description and scope", () => {
    const inserted = read(withExampleInserted(newModelText(example.domainStory.title)));
    const { scope: _scope, ...exampleStory } = example.domainStory;

    expect(inserted).toEqual({ ...example, domainStory: { ...exampleStory, description: "" } });
    expect(Object.keys(inserted.domainStory)).toEqual(Object.keys(exampleStory));
  });

  it("adds the icons the example draws to the file's own and keeps the file's artwork and order", () => {
    const own = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"/>';
    const story = read(EMPTY_DOCUMENT);
    const text = JSON.stringify({
      ...story,
      iconSet: { name: "mine", actors: { Robot: own, Person: own }, workObjects: { Ship: own } },
    });
    const inserted = read(withExampleInserted(text));

    expect(inserted.iconSet.name).toBe("mine");
    expect(Object.entries(inserted.iconSet.actors)).toEqual([
      ["Robot", own],
      ["Person", own],
    ]);
    expect(Object.entries(inserted.iconSet.workObjects)).toEqual([
      ["Ship", own],
      ["Document", STARTER_ICON_SET.workObjects["Document"]],
    ]);
  });

  it("gives a blank file the whole example", () => {
    expect(withExampleInserted("\n")).toBe(EXAMPLE_DOCUMENT);
  });

  it("leaves a story with content, an invalid file and a legacy story untouched", () => {
    expect(withExampleInserted(EXAMPLE_DOCUMENT)).toBe(EXAMPLE_DOCUMENT);
    expect(withExampleInserted('{ "broken": ')).toBe('{ "broken": ');
    expect(withExampleInserted("[]")).toBe("[]");
  });
});
