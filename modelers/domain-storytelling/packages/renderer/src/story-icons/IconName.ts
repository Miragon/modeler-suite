import { NewDomainStory } from "@miragon/domain-storytelling-schema-model";

/** What a file system or egon.io leaves out of an icon's name. */
const NOT_IN_A_NAME = /[/\\:*?"<>|()]/g;

const NUMBER_ALONE = /^\d+$/;

/**
 * The name of the user's own icon, spelled as egon.io spells it: hyphens for white space, which
 * egon.io takes out of an element's icon name but not out of the icon set, and none of the
 * characters it drops from a file's name.
 */
export class IconName {
  readonly text: string;

  constructor(typed: string) {
    this.text = NewDomainStory.oneLineTitle(typed.replace(NOT_IN_A_NAME, "")).replaceAll(" ", "-");
  }

  /** The name a file suggests: "Loading bay.svg" is "Loading-bay". */
  static ofFile(fileName: string): IconName {
    return new IconName(fileName.replace(/\.[^.]*$/, ""));
  }

  /**
   * Why the icon cannot have the name. A number alone is refused, since a story file lists its
   * icons as the keys of an object, which put numbers first whatever their order.
   */
  problem(takenBy: (name: string) => string | undefined): string | undefined {
    if (this.text === "") return "Give the icon a name.";
    if (NUMBER_ALONE.test(this.text)) return "Give the icon a name with a letter in it.";
    const taken = takenBy(this.text);
    return taken === undefined
      ? undefined
      : `The story already has an icon “${taken}”. Choose another name.`;
  }
}
