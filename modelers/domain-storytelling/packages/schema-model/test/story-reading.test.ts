import { checkStoryDocumentText, mergeDomainStoryText } from "egon-core/document";
import { describe, expect, it, vi } from "vitest";
import { EMPTY_DOCUMENT, EXAMPLE_DOCUMENT, newModelText } from "../src/index.js";
import { StoryReading, domainStorytellingNotation } from "../src/notation/index.js";

vi.mock("egon-core/document", async (importOriginal) => {
  const original = await importOriginal<{
    checkStoryDocumentText: typeof checkStoryDocumentText;
  }>();
  return { ...original, checkStoryDocumentText: vi.fn(original.checkStoryDocumentText) };
});

const ICON_SET = { name: "", actors: {}, workObjects: {} };
const MOVIEGOER = { id: "shape_m", type: "domainStory:actorPerson", name: "Moviegoer", x: 0, y: 0 };
const CASHIER = { id: "shape_c", type: "domainStory:actorPerson", name: "Cashier", x: 400, y: 0 };
const SEATS = {
  id: "shape_s",
  type: "domainStory:workObjectDocument",
  name: "Seats",
  x: 200,
  y: 0,
};
const LINE = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
];

function activity(id: string, [source, target]: [string, string], name: string, number?: number) {
  return {
    id,
    type: "domainStory:activity",
    name,
    ...(number === undefined ? {} : { number }),
    source,
    target,
    waypoints: LINE,
  };
}

const ELEMENTS = [
  MOVIEGOER,
  CASHIER,
  SEATS,
  activity("connection_1", ["shape_m", "shape_s"], "asks for", 1),
  activity("connection_2", ["shape_s", "shape_c"], "at"),
];

function outline(text: string): Record<string, readonly string[]> {
  return Object.fromEntries(
    domainStorytellingNotation
      .outline(text)
      .sections.map((section) => [section.title, section.lines]),
  );
}

describe("StoryReading", () => {
  it("outlines the example: the story, its actors and work objects, sentences, groups, notes", () => {
    expect(outline(EXAMPLE_DOCUMENT)).toEqual({
      Story: [
        "Title: Buying a cinema ticket",
        "Description: A moviegoer buys two seats for the evening show at the box office.",
        "Scope: fine-grained, as-is, pure",
      ],
      Actors: ["Person: Cashier (in Box office)", "Person: Moviegoer"],
      "Work objects": ["Document: Ticket", "Document: Two seats"],
      Activities: [
        "1. Moviegoer asks for Two seats at Cashier",
        "2. Cashier hands over Ticket to Moviegoer",
      ],
      Groups: ["Box office: Cashier"],
      Annotations: ["Pays by card (on Moviegoer)"],
    });
  });

  it("outlines a new story by its title alone, and the empty story not at all", () => {
    expect(outline(newModelText("Buying a ticket"))).toEqual({ Story: ["Title: Buying a ticket"] });
    expect(domainStorytellingNotation.outline(EMPTY_DOCUMENT).sections).toEqual([]);
  });

  it("outlines nothing of a text the import refuses, and does not throw", () => {
    for (const text of ["", "{", "null", JSON.stringify({ dst: 5 }), "\u0000"]) {
      expect(domainStorytellingNotation.outline(text).sections, text).toEqual([]);
    }
  });

  it("outlines every shape egon.io wrote: EGN 4.0.0, legacy dst as a list or JSON text, the bare list", () => {
    const sentences = ["1. Moviegoer asks for Seats at Cashier"];
    const legacy = [...ELEMENTS, { info: "At the box office" }, { version: "2.2.0" }];
    for (const text of [
      JSON.stringify({ iconSet: ICON_SET, domainStory: { businessObjects: ELEMENTS } }),
      JSON.stringify({ domain: ICON_SET, dst: legacy }),
      JSON.stringify({ domain: JSON.stringify(ICON_SET), dst: JSON.stringify(legacy) }),
      JSON.stringify(legacy),
    ]) {
      expect(outline(text).Activities, text).toEqual(sentences);
      expect(outline(text).Actors, text).toEqual(["Person: Cashier", "Person: Moviegoer"]);
    }
    expect(outline(JSON.stringify({ dst: legacy })).Story).toEqual([
      "Description: At the box office",
    ]);
  });

  it("tells the sentences in sequence order, an activity from an actor without a number numbered as the import numbers it", () => {
    const text = JSON.stringify({
      iconSet: ICON_SET,
      domainStory: {
        businessObjects: [
          ...ELEMENTS,
          { ...SEATS, id: "shape_t", name: "" },
          activity("connection_3", ["shape_c", "shape_t"], "", 2),
          activity("connection_0", ["shape_c", "shape_m"], "greets"),
          activity("connection_9", ["shape_m", "shape_gone"], "leaves", 3),
        ],
      },
    });
    expect(outline(text).Activities).toEqual([
      "1. Moviegoer asks for Seats at Cashier",
      "2. Cashier → (unnamed Document)",
      "3. Cashier greets Moviegoer",
    ]);
    expect(outline(text)["Work objects"]).toEqual(["Document: (unnamed)", "Document: Seats"]);
  });

  it("outlines a document written as JSON text, as the import opens it", () => {
    expect(outline(JSON.stringify(EXAMPLE_DOCUMENT))).toEqual(outline(EXAMPLE_DOCUMENT));
    const legacy = JSON.stringify([...ELEMENTS, { version: "2.2.0" }]);
    expect(outline(JSON.stringify(legacy)).Activities).toEqual([
      "1. Moviegoer asks for Seats at Cashier",
    ]);
  });

  describe("sequence numbers, as egon-core's import repairs them", () => {
    const ALICE = { ...MOVIEGOER, id: "shape_alice", name: "Alice" };
    const BOB = { ...CASHIER, id: "shape_bob", name: "Bob" };
    const INVOICE = { ...SEATS, id: "shape_invoice", name: "Invoice" };
    const activitiesOf = (businessObjects: unknown[]) =>
      outline(JSON.stringify({ iconSet: ICON_SET, domainStory: { businessObjects } })).Activities;

    it("numbers an activity from an actor and drops the number of one from a work object", () => {
      expect(
        activitiesOf([
          ALICE,
          BOB,
          INVOICE,
          activity("connection_sends", ["shape_alice", "shape_invoice"], "sends"),
          activity("connection_to", ["shape_invoice", "shape_bob"], "to", 1),
        ]),
      ).toEqual(["1. Alice sends Invoice to Bob"]);
    });

    it.each([0, 1.5, -3, 10_000])(
      "gives an activity from an actor numbered %s the lowest number still free",
      (number) => {
        expect(
          activitiesOf([
            ALICE,
            BOB,
            activity("connection_a", ["shape_alice", "shape_bob"], "greets", number),
            activity("connection_b", ["shape_bob", "shape_alice"], "answers", 1),
            activity("connection_c", ["shape_alice", "shape_bob"], "thanks", 3),
          ]),
        ).toEqual(["1. Bob answers Alice", "2. Alice greets Bob", "3. Alice thanks Bob"]);
      },
    );

    it("keeps a valid number twice, and lets no dropped activity reserve one", () => {
      expect(
        activitiesOf([
          ALICE,
          BOB,
          activity("connection_a", ["shape_alice", "shape_bob"], "greets", 2),
          activity("connection_b", ["shape_bob", "shape_alice"], "answers", 2),
          activity("connection_gone", ["shape_alice", "shape_gone"], "leaves", 1),
          activity("connection_c", ["shape_alice", "connection_a"], "points at", 3),
          activity("connection_d", ["shape_alice", "shape_bob"], "thanks"),
        ]),
      ).toEqual(["1. Alice thanks Bob", "2. Alice greets Bob", "2. Bob answers Alice"]);
    });
  });

  it("reads a long chain of activities, many groups and many annotations in linear time", () => {
    const size = 10_000;
    const groups = Array.from({ length: size }, (_, index) => ({
      id: `shape_g${index}`,
      type: "domainStory:group",
      name: `G${index}`,
      x: 0,
      y: 0,
    }));
    const workObjects = Array.from({ length: size }, (_, index) => ({
      ...SEATS,
      id: `shape_w${index}`,
      name: `W${index}`,
      parent: `shape_g${index}`,
    }));
    const chain = workObjects
      .slice(1)
      .map((workObject, index) =>
        activity(`connection_${index}`, [`shape_w${index}`, workObject.id], "to"),
      );
    const annotations = workObjects.map((workObject, index) => [
      { id: `shape_n${index}`, type: "domainStory:textAnnotation", text: "note", x: 0, y: 0 },
      {
        id: `connection_n${index}`,
        type: "domainStory:connection",
        source: `shape_n${index}`,
        target: workObject.id,
        waypoints: LINE,
      },
    ]);
    const text = JSON.stringify({
      iconSet: ICON_SET,
      domainStory: {
        businessObjects: [...groups, ...workObjects, ...chain, ...annotations.flat()],
      },
    });
    // egon-core's check, which the outline runs first, is linear: the outline adds little to it.
    const checkStarted = performance.now();
    checkStoryDocumentText(text);
    const checkDuration = performance.now() - checkStarted;
    const outlineStarted = performance.now();
    const read = outline(text);
    expect(performance.now() - outlineStarted - checkDuration).toBeLessThan(1_000);
    expect(read.Activities).toHaveLength(1);
    expect(read.Groups).toHaveLength(size);
    expect(read.Groups).toContain("G7: W7");
    expect(read.Annotations).toHaveLength(size);
  }, 30_000);

  it("drops an annotation link the import drops, one to an activity", () => {
    const text = JSON.stringify({
      iconSet: ICON_SET,
      domainStory: {
        businessObjects: [
          ...ELEMENTS,
          { id: "shape_n", type: "domainStory:textAnnotation", text: "Note", x: 0, y: 0 },
          {
            id: "connection_n",
            type: "domainStory:connection",
            source: "shape_n",
            target: "connection_1",
            waypoints: LINE,
          },
          {
            id: "connection_m",
            type: "domainStory:connection",
            source: "shape_m",
            target: "shape_n",
            waypoints: LINE,
          },
        ],
      },
    });
    expect(outline(text).Annotations).toEqual(["Note (on Moviegoer)"]);
  });

  it("folds names onto one line", () => {
    const text = JSON.stringify({
      iconSet: ICON_SET,
      domainStory: {
        businessObjects: [{ ...MOVIEGOER, name: "Movie\ngoer  " }],
        title: " A\nstory",
      },
    });
    expect(outline(text)).toEqual({ Story: ["Title: A story"], Actors: ["Person: Movie goer"] });
  });

  it("tells the sentences with the numbers the canvas shows, and none of a refused text", () => {
    expect(new StoryReading(EXAMPLE_DOCUMENT).sentences()).toEqual([
      { number: 1, text: "Moviegoer asks for Two seats at Cashier" },
      { number: 2, text: "Cashier hands over Ticket to Moviegoer" },
    ]);
    const loose = JSON.stringify({
      iconSet: ICON_SET,
      domainStory: {
        businessObjects: [SEATS, CASHIER, activity("connection_2", ["shape_s", "shape_c"], "at")],
      },
    });
    expect(new StoryReading(loose).sentences()).toEqual([
      { number: undefined, text: "Seats at Cashier" },
    ]);
    expect(new StoryReading("{").sentences()).toEqual([]);
  });

  it("merges with egon-core's text merge", () => {
    expect(domainStorytellingNotation.merge).toBe(mergeDomainStoryText);
  });

  it("finds by running egon-core's check once, without reading the story for an outline", () => {
    const check = vi.mocked(checkStoryDocumentText);
    check.mockClear();
    expect(domainStorytellingNotation.findings(EXAMPLE_DOCUMENT)).toEqual([]);
    expect(check).toHaveBeenCalledTimes(1);
    check.mockClear();
    domainStorytellingNotation.outline(EXAMPLE_DOCUMENT);
    expect(check).toHaveBeenCalledTimes(1);
  });

  it("finds what documentProblems finds, counted from 1", () => {
    expect(domainStorytellingNotation.findings('{\n  "dst": 5\n}')).toEqual([
      expect.objectContaining({
        code: "story-unreadable",
        severity: "error",
        line: 2,
        column: 10,
        endLine: 2,
        endColumn: 11,
      }),
    ]);
  });
});
