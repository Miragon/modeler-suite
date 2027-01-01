import { EGN_VERSION, STARTER_ICON_SET } from "./egn.js";
import { documentProblems } from "./problems.js";

interface Point {
  readonly x: number;
  readonly y: number;
}

/** An EGN document as "Insert example" reads it. */
interface StoryDocument {
  readonly iconSet: {
    readonly actors?: Readonly<Record<string, string>>;
    readonly workObjects?: Readonly<Record<string, string>>;
    readonly [key: string]: unknown;
  };
  readonly domainStory: { readonly businessObjects: readonly unknown[]; [key: string]: unknown };
  readonly [key: string]: unknown;
}

/**
 * A small domain story, the example of every host, and how a file takes it in: a moviegoer asks a
 * cashier for two seats and gets a ticket.
 */
export class CinemaTicketExample {
  readonly #documentText: string;

  /** `documentText` is the text of the file the example goes into. */
  constructor(documentText: string) {
    this.#documentText = documentText;
  }

  static #activity(
    { id, name, number }: { readonly id: string; readonly name: string; readonly number?: number },
    [source, target]: readonly [string, string],
    waypoints: readonly Point[],
  ) {
    return {
      id,
      type: "domainStory:activity",
      name,
      ...(number === undefined ? {} : { number }),
      source,
      target,
      waypoints,
    };
  }

  static #iconShape(id: string, type: string, name: string, [x, y]: readonly [number, number]) {
    return { id, type, name, x, y };
  }

  /*
   * The note lies lowest and the group furthest right, so shapes and not labels bound the story:
   * egon-core measures a label a fraction of a pixel apart at another zoom, and a fit to a label's
   * edge would then differ from one import to the next.
   *
   * Each element lists its fields in the order egon-core's canonical writer writes them, and the
   * elements go by id in code-point order, so `JSON.stringify` writes the canonical text.
   */
  static readonly #DOCUMENT = {
    iconSet: STARTER_ICON_SET,
    domainStory: {
      businessObjects: [
        CinemaTicketExample.#activity(
          { id: "connection_asks", name: "asks for", number: 1 },
          ["shape_moviegoer", "shape_seats"],
          [
            { x: 175, y: 188 },
            { x: 350, y: 188 },
          ],
        ),
        CinemaTicketExample.#activity(
          { id: "connection_at", name: "at" },
          ["shape_seats", "shape_cashier"],
          [
            { x: 425, y: 188 },
            { x: 600, y: 188 },
          ],
        ),
        CinemaTicketExample.#activity(
          { id: "connection_hands", name: "hands over", number: 2 },
          ["shape_cashier", "shape_ticket"],
          [
            { x: 620, y: 225 },
            { x: 425, y: 350 },
          ],
        ),
        {
          id: "connection_note",
          type: "domainStory:connection",
          name: "",
          source: "shape_moviegoer",
          target: "shape_note",
          waypoints: [
            { x: 137, y: 225 },
            { x: 120, y: 380 },
          ],
        },
        CinemaTicketExample.#activity(
          { id: "connection_to", name: "to" },
          ["shape_ticket", "shape_moviegoer"],
          [
            { x: 350, y: 350 },
            { x: 160, y: 225 },
          ],
        ),
        {
          id: "shape_box_office",
          type: "domainStory:group",
          name: "Box office",
          x: 560,
          y: 100,
          width: 160,
          height: 150,
        },
        {
          ...CinemaTicketExample.#iconShape(
            "shape_cashier",
            "domainStory:actorPerson",
            "Cashier",
            [600, 150],
          ),
          parent: "shape_box_office",
        },
        CinemaTicketExample.#iconShape(
          "shape_moviegoer",
          "domainStory:actorPerson",
          "Moviegoer",
          [100, 150],
        ),
        {
          id: "shape_note",
          type: "domainStory:textAnnotation",
          name: "",
          text: "Pays by card",
          x: 60,
          y: 380,
          width: 120,
          height: 40,
        },
        CinemaTicketExample.#iconShape(
          "shape_seats",
          "domainStory:workObjectDocument",
          "Two seats",
          [350, 150],
        ),
        CinemaTicketExample.#iconShape(
          "shape_ticket",
          "domainStory:workObjectDocument",
          "Ticket",
          [350, 330],
        ),
      ],
      title: "Buying a cinema ticket",
      description: "A moviegoer buys two seats for the evening show at the box office.",
      version: EGN_VERSION,
      scope: { granularity: "fine-grained", pointInTime: "as-is", domainPurity: "pure" },
    },
  };

  /**
   * The example as canonical text. The web app opens it, VS Code's "New Domain Story from
   * Example" writes it, and `example/buying-a-cinema-ticket.egn` holds the same bytes.
   */
  static readonly text = `${JSON.stringify(CinemaTicketExample.#DOCUMENT, null, 2)}\n`;

  /**
   * The document with the example's actors, work objects and activities in it, as "Insert
   * example" of the empty-file hint writes it. What the file already holds (its title,
   * description, icons, keys of other tools) stays, so it needs no confirmation (guide §13.5); the
   * two icons the example draws join the file's where they are missing. A blank file gets the whole
   * example. A file that is not an empty story (it gained content meanwhile, or does not open) is
   * returned unchanged: nothing of it is overwritten.
   */
  withExampleInserted(): string {
    if (this.#documentText.trim() === "") return CinemaTicketExample.text;
    const current = this.#emptyStory();
    if (!current) return this.#documentText;
    const example = CinemaTicketExample.#DOCUMENT;
    const { actors, workObjects } = example.iconSet;
    const inserted = {
      ...current,
      iconSet: {
        ...current.iconSet,
        actors: CinemaTicketExample.#withIcon(current.iconSet.actors, "Person", actors),
        workObjects: CinemaTicketExample.#withIcon(
          current.iconSet.workObjects,
          "Document",
          workObjects,
        ),
      },
      domainStory: { ...current.domainStory, businessObjects: example.domainStory.businessObjects },
    };
    return `${JSON.stringify(inserted, null, 2)}\n`;
  }

  /** The file's own icons in their order, and the one the example draws, unless the file has it. */
  static #withIcon(
    own: Readonly<Record<string, string>> | undefined,
    name: string,
    starters: Readonly<Record<string, string>>,
  ): Record<string, string | undefined> {
    return { ...own, [name]: own?.[name] ?? starters[name] };
  }

  /** The file as an EGN document without a single element; a legacy DST array is not one. */
  #emptyStory(): StoryDocument | undefined {
    if (documentProblems(this.#documentText).some((problem) => problem.severity === "error")) {
      return undefined;
    }
    let document: unknown;
    try {
      document = JSON.parse(this.#documentText);
    } catch {
      return undefined;
    }
    if (!CinemaTicketExample.#isObject(document)) return undefined;
    if (!CinemaTicketExample.#isObject(document["iconSet"])) return undefined;
    const story = document["domainStory"];
    if (!CinemaTicketExample.#isObject(story) || !Array.isArray(story["businessObjects"])) {
      return undefined;
    }
    return story["businessObjects"].length === 0 ? (document as StoryDocument) : undefined;
  }

  static #isObject(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }
}

/** The example as canonical text (`CinemaTicketExample.text`). */
export const EXAMPLE_DOCUMENT: string = CinemaTicketExample.text;
