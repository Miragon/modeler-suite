import type { StoryIconCategory } from "@miragon/domain-storytelling-schema-model";
import type ContextPad from "diagram-js/lib/features/context-pad/ContextPad";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type { Injector } from "didi";
import type { CollaborativeExtensions } from "egon-core/collaborative";
import type { IconSanitizer } from "./IconArtwork.js";
import { ICON_CATEGORIES, IconDraft } from "./IconDraft.js";

/** The story whose icons "Icons…" edits: its client and the live editor session that draws it. */
export interface StoryWithIcons {
  readonly extensions: CollaborativeExtensions;
  session(): Injector;
  /** Runs `edit` so the host hears of its changes once. */
  asOneChange(edit: () => void): void;
}

/** The icon set of the story on the canvas, as "Icons…" reads and replaces it. */
export class StoryIconSet {
  constructor(private readonly story: StoryWithIcons) {}

  draft(): IconDraft {
    return new IconDraft(this.story.extensions.getIconConfiguration());
  }

  sanitizer(): IconSanitizer {
    return this.story.session().get<IconSanitizer>("domainStoryIconSanitizer");
  }

  /**
   * Writes the whole draft at once: one content change for the host and, as egon-core has it, no
   * undo step. The set keeps its name. egon-core's palette follows by itself; an open context pad
   * offers an entry per icon and is built again here (https://github.com/Miragon/egon-core/issues/511).
   *
   * Icon by icon, never through `loadIcons`: egon-core takes such a set for the host's own choice
   * and gives it to every story without an icon set that is imported later (its ADR ICO-7). An icon
   * added by itself also draws the elements that had no artwork before.
   */
  apply(draft: IconDraft): void {
    if (!draft.isChanged()) return;
    this.story.asOneChange(() => {
      for (const category of ICON_CATEGORIES) this.#write(category, draft);
    });
    this.#rebuildContextPad();
  }

  #write(category: StoryIconCategory, draft: IconDraft): void {
    const { extensions } = this.story;
    const before = extensions.getIcons()[category === "actor" ? "actors" : "workObjects"];
    const icons = draft.icons(category);
    const names = icons.map(({ name }) => name);
    for (const name of Object.keys(before))
      if (!names.includes(name)) extensions.removeIcon(category, name);
    for (const { name, artwork } of icons)
      if (!Object.hasOwn(before, name) || before[name] !== artwork)
        extensions.addIcon(category, name, artwork);
    extensions.setIconOrder(category, names);
  }

  #rebuildContextPad(): void {
    const session = this.story.session();
    const contextPad = session.get<ContextPad>("contextPad");
    const [selected, ...others] = session.get<Selection>("selection").get();
    if (selected && others.length === 0 && contextPad.isOpen(selected))
      contextPad.open(selected, true);
  }
}
