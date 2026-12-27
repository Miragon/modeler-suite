import type Palette from "diagram-js/lib/features/palette/Palette";
import type HandTool from "diagram-js/lib/features/hand-tool/HandTool";
import type { PaletteEntries, PaletteEntry } from "diagram-js/lib/features/palette/PaletteProvider";

/** After egon-core's provider (diagram-js's default 1000), so its entries are there to adjust. */
const AFTER_EGON_CORE = 500;

const HAND_ENTRY = "hand-tool";

/** What the suite's chrome reads of a tool entry: a short title and its key as a chip of its own. */
const TOOL_TITLES: Readonly<Record<string, { title: string; shortcut: string }>> = {
  "lasso-tool": { title: "Lasso", shortcut: "L" },
  [HAND_ENTRY]: { title: "Hand", shortcut: "H" },
  "space-tool": { title: "Space", shortcut: "S" },
};

/** egon-core's service `editorReadOnly`, read anew each time. */
interface EditorReadOnly {
  readonly current: boolean;
}

/**
 * The palette's tools as the suite's chrome shows them (guide §5.5): Lasso, Hand and Space in the
 * group `tools`, each with a short title and its key as a separate `shortcut`. egon-core binds H to
 * the hand tool but offers it in no entry, so this adds one, drawn as egon-core draws its tool
 * glyphs (`icon-domain-story-hand-tool` in the renderer's stylesheet).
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
      const adjusted: PaletteEntries = {};
      for (const [id, entry] of Object.entries(entries)) {
        adjusted[id] = StoryPaletteTools.#retitled(id, entry);
        if (id === "lasso-tool")
          adjusted[HAND_ENTRY] = StoryPaletteTools.#retitled(HAND_ENTRY, this.handEntry());
      }
      return adjusted;
    };
  }

  private handEntry(): PaletteEntry {
    return {
      group: "tools",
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

  static #retitled(id: string, entry: PaletteEntry): PaletteEntry {
    const tool = TOOL_TITLES[id];
    return tool ? { ...entry, ...tool } : entry;
  }
}
