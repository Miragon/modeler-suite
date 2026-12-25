import type { Finding, NotationDescriptor } from "@miragon/modeler-api";
import { EGN_SUFFIX } from "../egn.js";
import { CinemaTicketExample } from "../example.js";
import { NewDomainStory } from "../new-model.js";
import { documentProblems } from "../problems.js";

/**
 * What a host without the canvas knows of domain stories: the web app's chrome, VS Code's extension
 * side and its Problems view. It is the contract's `NotationDescriptor` but for the merge and the
 * outline: egon-core holds the merge (`mergeDomainStoryText`), which the schema model may not
 * import (P1), and the outline waits for that, so no host reads a descriptor of its own here yet.
 */
export type DomainStoryNotation = Omit<NotationDescriptor, "merge" | "outline">;

/** The findings of a text, as the contract counts their places: lines and columns from 1. */
class StoryFindings {
  readonly #text: string;

  constructor(text: string) {
    this.#text = text;
  }

  findings(): Finding[] {
    return documentProblems(this.#text).map((problem) => ({
      code: problem.code,
      severity: problem.severity,
      message: problem.message,
      line: problem.start.line + 1,
      column: problem.start.character + 1,
      endLine: problem.end.line + 1,
      endColumn: problem.end.character + 1,
    }));
  }
}

/** Domain stories as a host without the canvas needs them. */
export const domainStorytellingNotation: DomainStoryNotation = {
  id: "domain-story",
  name: "Domain story",
  collectionName: "Domain Storytelling",
  fileSuffixes: [EGN_SUFFIX],
  // Light only: egon-core draws its elements in fixed light colours (guide §13.5).
  themes: Object.freeze(["light"] as const),
  exampleText: CinemaTicketExample.text,
  newModelText: (title) => new NewDomainStory(title).text(),
  withExampleInserted: (documentText) =>
    new CinemaTicketExample(documentText).withExampleInserted(),
  findings: (text) => new StoryFindings(text).findings(),
};
