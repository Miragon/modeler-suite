import type { DiagramMenuCheckbox, DiagramMenuDialog } from "./menu-entries.js";

/** The replay as the menu reads and toggles it; the modeler's `replay` fits but for its chrome. */
interface DiagramMenuReplay {
  isPossible(): boolean;
  isRunning(): boolean;
  start(): void;
  stop(): void;
}

/** What the Model group does, one member per entry. */
export interface DiagramModelActions {
  readonly replay: DiagramMenuReplay;
  showStoryProperties(): void;
  showStoryIcons(): void;
}

/**
 * The Model group: what only a story has. The shell disables an entry that changes the story while
 * the canvas is read-only.
 */
export class ModelEntries {
  constructor(private readonly actions: DiagramModelActions) {}

  entries(): (DiagramMenuCheckbox | DiagramMenuDialog)[] {
    const { replay } = this.actions;
    return [
      {
        kind: "checkbox",
        id: "replay-story",
        label: "Replay story",
        keepEnabledWhenReadOnly: true,
        disabled: () => !replay.isPossible(),
        checked: () => replay.isRunning(),
        onToggle: (checked) => (checked ? replay.start() : replay.stop()),
      },
      {
        kind: "dialog",
        id: "story-properties",
        label: "Story properties…",
        onSelect: () => this.actions.showStoryProperties(),
      },
      {
        kind: "dialog",
        id: "story-icons",
        label: "Icons…",
        onSelect: () => this.actions.showStoryIcons(),
      },
    ];
  }
}
