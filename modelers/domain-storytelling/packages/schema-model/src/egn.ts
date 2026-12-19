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

/**
 * The icon set a new story starts with: egon-core's starter icons (`starterIcons` of
 * `egon-core/icons`), Person and Document, as its export writes their artwork. A new file carries
 * it, so the palette offers an actor and a work object, and loading the icons later would mark the
 * file changed.
 */
export const STARTER_ICON_SET: EgnIconSet = Object.freeze({
  name: "egon-default",
  actors: Object.freeze({
    Person:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 26">\n    <path d="M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8Zm0 10c3 0 8 1.5 8 4.5V22H4v-3.5C4 15.5 9 14 12 14Z"/>\n</svg>',
  }),
  workObjects: Object.freeze({
    Document:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 26">\n    <path d="M6 2h8l6 6v16H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm7 2v5h5ZM8 14h8v-2H8Zm0 4h8v-2H8Z"/>\n</svg>',
  }),
});
