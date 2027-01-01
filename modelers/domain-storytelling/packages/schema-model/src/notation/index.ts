import type { NotationDescriptor } from "@miragon/modeler-api";
import { mergeDomainStoryText } from "egon-core/document";
import { EGN_SUFFIX } from "../egn.js";
import { CinemaTicketExample } from "../example.js";
import { NewDomainStory } from "../new-model.js";
import { StoryReading } from "./story-reading.js";

export { StoryReading, type StorySentence } from "./story-reading.js";

/**
 * Domain stories as a host without the canvas needs them: the web app's chrome, VS Code's extension
 * side and its Problems view, agents. egon-core holds the merge (`mergeDomainStoryText` of
 * `egon-core/document`, which needs no diagram-js and no DOM).
 */
export const domainStorytellingNotation: NotationDescriptor = {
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
  merge: mergeDomainStoryText,
  findings: (text) => new StoryReading(text).findings(),
  outline: (text) => new StoryReading(text).outline(),
};
