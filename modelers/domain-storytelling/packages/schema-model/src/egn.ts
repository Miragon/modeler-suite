import { MaterialArtwork, type MaterialIcon } from "./icons/material-icon.js";
import { STARTER_ACTORS, STARTER_WORK_OBJECTS } from "./icons/starter-icons.js";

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

/** Material Icons as the icon map of a story file. */
class StarterIcons {
  constructor(private readonly icons: readonly MaterialIcon[]) {}

  map(): Readonly<Record<string, string>> {
    return Object.freeze(
      Object.fromEntries(this.icons.map((icon) => [icon.name, new MaterialArtwork(icon).svg()])),
    );
  }
}

/**
 * The icon set a new story starts with: the names, the order and the set name of egon.io's default
 * set, drawn as Material Icons in the spelling egon-core's export writes. The example carries it
 * too, so its palette is a new story's, and loading the icons later would mark the file changed.
 */
export const STARTER_ICON_SET: EgnIconSet = Object.freeze({
  name: "default",
  actors: new StarterIcons(STARTER_ACTORS).map(),
  workObjects: new StarterIcons(STARTER_WORK_OBJECTS).map(),
});
