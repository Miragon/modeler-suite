import { ICON_CATALOGUE, type StoryIconCategory } from "@miragon/domain-storytelling-schema-model";
import type { CollaborativeExtensions } from "egon-core/collaborative";

type IconConfiguration = ReturnType<CollaborativeExtensions["getIconConfiguration"]>;

export const ICON_CATEGORIES: readonly StoryIconCategory[] = ["actor", "workObject"];

/** An icon the dialog offers for either category. */
export interface OfferedIcon {
  readonly name: string;
  readonly artwork: string;
  /** The category it is mostly used in, or was in when the dialog opened. */
  readonly category: StoryIconCategory;
  /** Other words a search finds it by. */
  readonly keywords: string;
}

/**
 * The story's palette while the user edits it. egon-core shares artwork by name, over both
 * categories and with the elements that are drawn already, so a name the story draws with keeps
 * the story's artwork, also where the catalogue has an icon of that name.
 */
export class IconDraft {
  readonly #story: IconConfiguration;
  readonly #names: Record<StoryIconCategory, string[]>;
  readonly #offers: Map<string, OfferedIcon>;

  constructor(story: IconConfiguration) {
    this.#story = story;
    this.#names = {
      actor: [...story.selected.actor],
      workObject: [...story.selected.workObject],
    };
    this.#offers = new Map(ICON_CATALOGUE.map((icon) => [icon.name, icon]));
    for (const category of ICON_CATEGORIES)
      for (const name of [...story.selected[category], ...story.used[category]])
        this.#offerStoryIcon(name, category);
  }

  /** The palette's icons of a category, in their order. */
  icons(category: StoryIconCategory): readonly OfferedIcon[] {
    return this.#names[category].flatMap((name) => this.#offers.get(name) ?? []);
  }

  has(category: StoryIconCategory, name: string): boolean {
    return this.#names[category].includes(name);
  }

  /** Whether an element of the story is drawn with the icon. */
  isUsed(category: StoryIconCategory, name: string): boolean {
    return this.#story.used[category].includes(name);
  }

  /** What a search finds for a category: every word in the name or the keywords, its own icons first. */
  search(category: StoryIconCategory, query: string): readonly OfferedIcon[] {
    const words = IconDraft.#words(query);
    const found = [...this.#offers.values()].filter(({ name, keywords }) => {
      const text = IconDraft.#words(`${name} ${keywords}`).join(" ");
      return words.every((word) => text.includes(word));
    });
    return [
      ...found.filter((icon) => icon.category === category),
      ...found.filter((icon) => icon.category !== category),
    ];
  }

  /** At the end of the category's icons. */
  add(category: StoryIconCategory, name: string): void {
    if (!this.has(category, name)) this.#names[category].push(name);
  }

  remove(category: StoryIconCategory, name: string): void {
    this.#names[category] = this.#names[category].filter((other) => other !== name);
  }

  /** One place up (-1) or down (1); false at the end of the list. */
  move(category: StoryIconCategory, name: string, step: -1 | 1): boolean {
    const names = this.#names[category];
    const from = names.indexOf(name);
    const neighbour = names[from + step];
    if (from === -1 || neighbour === undefined) return false;
    names[from + step] = name;
    names[from] = neighbour;
    return true;
  }

  /**
   * The name an icon of the palette or of an element already has, in either category and any case.
   * A name an element refers to without artwork is free: an icon of that name is what it lacks.
   */
  takenBy(name: string): string | undefined {
    const wanted = name.toLowerCase();
    return ICON_CATEGORIES.flatMap((category) => [
      ...this.#names[category],
      ...this.#story.used[category].filter((used) => this.#storyArtwork(used) !== undefined),
    ]).find((taken) => taken.toLowerCase() === wanted);
  }

  /** The user's own artwork under a name `takenBy` left free. */
  addOwn(category: StoryIconCategory, name: string, artwork: string): void {
    this.#offers.set(name, { name, artwork, category, keywords: "" });
    this.add(category, name);
  }

  isChanged(): boolean {
    return ICON_CATEGORIES.some((category) => {
      const before = this.#story.selected[category];
      const now = this.icons(category);
      return (
        now.length !== before.length ||
        now.some(
          ({ name, artwork }, index) =>
            name !== before[index] || artwork !== this.#storyArtwork(name),
        )
      );
    });
  }

  #offerStoryIcon(name: string, category: StoryIconCategory): void {
    const artwork = this.#storyArtwork(name);
    if (artwork === undefined) return;
    const known = this.#offers.get(name);
    this.#offers.set(name, {
      name,
      artwork,
      category: known?.category ?? category,
      keywords: known?.keywords ?? "",
    });
  }

  /** A story may call an icon `toString`, so only its own entries count. */
  #storyArtwork(name: string): string | undefined {
    const { catalog } = this.#story;
    return Object.hasOwn(catalog, name) ? catalog[name] : undefined;
  }

  /** egon.io's names hold hyphens for spaces: "credit card" finds Credit-Card. */
  static #words(text: string): string[] {
    return text
      .toLowerCase()
      .split(/[\s-]+/)
      .filter((word) => word !== "");
  }
}
