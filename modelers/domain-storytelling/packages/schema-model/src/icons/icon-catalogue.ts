import { ACTOR_ICONS } from "./actor-icons.js";
import { MaterialArtwork, type MaterialIcon } from "./material-icon.js";
import { STARTER_ACTORS, STARTER_WORK_OBJECTS } from "./starter-icons.js";
import { WORK_OBJECT_ICONS } from "./work-object-icons.js";

/** egon-core's names of the two kinds of element an icon draws. */
export type StoryIconCategory = "actor" | "workObject";

/** An icon the modeler offers for a story's palette. */
export interface CatalogueIcon {
  readonly name: string;
  /** The category it is mostly used in; a story may take it as the other one too. */
  readonly category: StoryIconCategory;
  /** Other words a search finds it by. */
  readonly keywords: string;
  readonly artwork: string;
}

class CategoryIcons {
  constructor(
    private readonly category: StoryIconCategory,
    private readonly icons: readonly MaterialIcon[],
  ) {}

  entries(): CatalogueIcon[] {
    return this.icons.map((icon) => ({
      name: icon.name,
      category: this.category,
      keywords: icon.keywords,
      artwork: new MaterialArtwork(icon).svg(),
    }));
  }
}

/** The icons that come with the modeler, in each category the ones of a new story first. */
export const ICON_CATALOGUE: readonly CatalogueIcon[] = Object.freeze([
  ...new CategoryIcons("actor", [...STARTER_ACTORS, ...ACTOR_ICONS]).entries(),
  ...new CategoryIcons("workObject", [...STARTER_WORK_OBJECTS, ...WORK_OBJECT_ICONS]).entries(),
]);
