import type Palette from "diagram-js/lib/features/palette/Palette";
import type HandTool from "diagram-js/lib/features/hand-tool/HandTool";
import type { PaletteEntries, PaletteEntry } from "diagram-js/lib/features/palette/PaletteProvider";

/** After egon-core's provider (diagram-js's default 1000), so its entries are there to adjust. */
const AFTER_EGON_CORE = 500;

const HAND_ENTRY = "hand-tool";

const TOOLS_GROUP = "tools";

/** How egon-core starts the title of an entry that creates an element: "Create Person". */
const CREATES = /^Create /;

/** What the suite's chrome reads of a tool entry: a short title and its key as a chip of its own. */
const TOOL_TITLES: Readonly<Record<string, { title: string; shortcut: string }>> = {
  "lasso-tool": { title: "Lasso", shortcut: "L" },
  [HAND_ENTRY]: { title: "Hand", shortcut: "H" },
  "space-tool": { title: "Space", shortcut: "S" },
};

/** Beside the actor "Group", people who act together, the frame needs a name of its own. */
const FRAME_ENTRY = "domainStory-group";
const FRAME_TITLE = "Group frame";

/** A palette entry under its id. */
type NamedEntry = [string, PaletteEntry];

/** egon-core's service `editorReadOnly`, read anew each time. */
interface EditorReadOnly {
  readonly current: boolean;
}

/**
 * The palette as the suite's chrome shows it (guide §5.5): first the tools Lasso, Hand and Space,
 * each with a short title and its key as a separate `shortcut`, then what creates an element, named
 * plainly ("Person"). The chrome draws the line between two groups, so egon-core's own separator
 * entries go. egon-core binds H to the hand tool but offers it in no entry, so this adds one, drawn
 * as egon-core draws its tool glyphs (`icon-domain-story-hand-tool` in the renderer's stylesheet).
 */
export default class StoryPaletteTools {
  static $inject = ["palette", "handTool", "editorReadOnly"];

  constructor(
    palette: Palette,
    private readonly handTool: HandTool,
    private readonly readOnly: EditorReadOnly,
  ) {
    palette.registerProvider(AFTER_EGON_CORE, this);
    this.letTheHandThroughTheLock(palette);
  }

  getPaletteEntries(): (entries: PaletteEntries) => PaletteEntries {
    return (entries) => {
      const shown = Object.entries(entries).filter(([, entry]) => !entry.separator);
      const tools = shown.filter(([, entry]) => entry.group === TOOLS_GROUP);
      const creating = shown.filter(([, entry]) => entry.group !== TOOLS_GROUP);
      return Object.fromEntries([
        ...tools.flatMap((tool) => this.withTheHand(tool)).map(StoryPaletteTools.#withItsKey),
        ...creating.map(StoryPaletteTools.#plainlyNamed),
      ]);
    };
  }

  /** The hand stands behind the lasso. */
  private withTheHand(tool: NamedEntry): NamedEntry[] {
    return tool[0] === "lasso-tool" ? [tool, [HAND_ENTRY, this.handEntry()]] : [tool];
  }

  private handEntry(): PaletteEntry {
    return {
      group: TOOLS_GROUP,
      className: "icon-domain-story-hand-tool",
      title: "Hand",
      action: { click: (event: Event) => this.activateHand(event) },
    };
  }

  private activateHand(event: Event): void {
    this.handTool.activateHand(event as MouseEvent, false, false);
  }

  /**
   * A read-only story keeps the hand tool (guide §13.5), which egon-core runs by its key, but its
   * palette acts on a locked story only for the entries it knows itself, the lasso. Goes once
   * egon-core offers the entry itself (egon-core#498).
   */
  private letTheHandThroughTheLock(palette: Palette): void {
    const triggerEntry = palette.triggerEntry.bind(palette);
    palette.triggerEntry = (entryId, action, event, autoActivate) =>
      entryId === HAND_ENTRY && action === "click" && this.readOnly.current
        ? this.activateHand(event)
        : triggerEntry(entryId, action, event, autoActivate);
  }

  static #withItsKey(this: void, [id, entry]: NamedEntry): NamedEntry {
    return [id, { ...entry, ...TOOL_TITLES[id] }];
  }

  /** "Create Person" is "Person"; an icon's own name stays as the story spells it. */
  static #plainlyNamed(this: void, [id, entry]: NamedEntry): NamedEntry {
    const title = id === FRAME_ENTRY ? FRAME_TITLE : entry.title?.replace(CREATES, "");
    return title ? [id, { ...entry, title }] : [id, entry];
  }
}
