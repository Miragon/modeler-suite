import { newStoryDocumentText } from "egon-core/document";

/** The suffix of a domain story file: EGN, the JSON format egon.io writes. */
export const EGN_SUFFIX = ".egn";

/** The EGN version every export writes. */
export const EGN_VERSION = "4.0.0";

/** An icon set as an EGN file holds it: the palette's actors and work objects, in their order. */
export interface EgnIconSet {
  readonly name: string;
  readonly actors: Readonly<Record<string, string>>;
  readonly workObjects: Readonly<Record<string, string>>;
}

const { iconSet: starterIconSet } = JSON.parse(newStoryDocumentText()) as { iconSet: EgnIconSet };

/**
 * The icon set a new story starts with: egon-core's starter icons, Person and Document, as its
 * export writes their artwork, read from the text of egon-core's new story
 * (`newStoryDocumentText`). The example carries it, so the palette offers an actor and a work
 * object, and loading the icons later would mark the file changed.
 */
export const STARTER_ICON_SET: EgnIconSet = Object.freeze({
  name: starterIconSet.name,
  actors: Object.freeze({ ...starterIconSet.actors }),
  workObjects: Object.freeze({ ...starterIconSet.workObjects }),
});
