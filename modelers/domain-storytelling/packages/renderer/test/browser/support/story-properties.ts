import { EXAMPLE_DOCUMENT } from "@miragon/domain-storytelling-schema-model";

interface StoryDocument {
  origin?: unknown;
  domainStory: {
    title: string;
    description: string;
    version: string;
    scope?: Record<string, unknown>;
    [unknownField: string]: unknown;
  };
}

/** Example stories that differ in what they say about themselves. */
export class PropertiesStory {
  /** The example as `change` leaves it, in the layout egon-core writes. */
  static withChange(change: (story: StoryDocument["domainStory"]) => void): string {
    const document = JSON.parse(EXAMPLE_DOCUMENT) as StoryDocument;
    change(document.domainStory);
    return `${JSON.stringify(document, null, 2)}\n`;
  }

  readonly #document: StoryDocument;

  constructor(text: string) {
    this.#document = JSON.parse(text) as StoryDocument;
  }

  /** The title, the description and the scope a text states. */
  stated(): Pick<StoryDocument["domainStory"], "title" | "description" | "scope"> {
    const { title, description, scope } = this.#document.domainStory;
    return { title, description, ...(scope === undefined ? {} : { scope }) };
  }
}
