import type { BoardLevel } from "@miragon/event-storming-schema-model";

/*
 * The board's entries of the chrome menu (guide §5.4), the same in every host. The types mirror
 * the menu groups of `@miragon/modeler-shell` structurally, so an app hands the result to the
 * shell as it is while the renderer never imports the shell.
 */

/** The icons the guide gives these entries (guide §5.14, the shell's common set). */
export type BoardMenuIcon = "file-image" | "file-code-corner" | "keyboard";

interface BoardMenuItem {
  readonly id: string;
  readonly label: string;
  readonly icon?: BoardMenuIcon;
  readonly keepEnabledWhenReadOnly?: boolean;
}

export interface BoardMenuAction extends BoardMenuItem {
  readonly kind: "action";
  readonly shortcut?: string;
  onSelect(): void;
}

export interface BoardMenuDialog extends BoardMenuItem {
  readonly kind: "dialog";
  onSelect(): void;
}

export interface BoardMenuCheckbox extends BoardMenuItem {
  readonly kind: "checkbox";
  checked(): boolean;
  onToggle(checked: boolean): void;
}

export interface BoardMenuRadioGroup {
  readonly kind: "radio";
  readonly id: string;
  readonly label: string;
  readonly options: ReadonlyArray<{ readonly value: string; readonly label: string }>;
  value(): string | undefined;
  onSelect(value: string): void;
}

export type BoardMenuEntry =
  BoardMenuAction | BoardMenuDialog | BoardMenuCheckbox | BoardMenuRadioGroup;

export interface BoardMenu {
  readonly model: readonly BoardMenuEntry[];
  readonly export: readonly BoardMenuEntry[];
  readonly help: readonly BoardMenuEntry[];
}

/** The workshop level of the board (`eventStormingModeling`). */
export interface BoardLevels {
  getLevel(): BoardLevel;
  setLevel(level: BoardLevel): void;
}

/** The type captions on the stickies (`eventStormingViewOptions`). */
export interface TypeCaptions {
  typeCaptionsVisible(): boolean;
  setTypeCaptionsVisible(visible: boolean): void;
}

export interface BoardExport {
  onSelect(): void;
  /** The chip of an app key that runs the same export, e.g. "⌘S". */
  readonly shortcut?: string | undefined;
}

/**
 * The exports a host offers, PNG first (guide §5.2). Both hosts offer PNG, SVG, the transparent PNG
 * and JSON; the web app adds .storm, which in VS Code is the file.
 */
export interface BoardExports {
  readonly png: BoardExport;
  readonly svg: BoardExport;
  readonly transparentPng?: BoardExport | undefined;
  readonly json?: BoardExport | undefined;
  readonly storm?: BoardExport | undefined;
}

/** The board's aggregates (`eventStormingAggregates`), behind "Aggregates…" in the Model group. */
export interface BoardAggregates {
  /** Read when `boardMenu` runs: the entry shows only while the board has a named aggregate. */
  hasAggregates(): boolean;
  /** Opens the dialog, e.g. `eventStormingAggregates.showDialog({ container, openDialog })`. */
  showAggregates(): void;
}

export interface BoardMenuActions {
  readonly levels: BoardLevels;
  readonly typeCaptions: TypeCaptions;
  /** Every toggle of the type captions, so the host can remember the choice. */
  onTypeCaptionsToggled?(visible: boolean): void;
  /** "Aggregates…" (issue #116); a host builds the menu again after every import and command. */
  readonly aggregates?: BoardAggregates | undefined;
  readonly exports: BoardExports;
  showKeyboardShortcuts(): void;
}

/** The web app's native-format export, in the Export group and in the shortcuts dialog. */
export const STORM_EXPORT_LABEL = "Export as .storm";

export const BOARD_LEVELS: ReadonlyArray<{ readonly value: BoardLevel; readonly label: string }> = [
  { value: "big-picture", label: "Big picture" },
  { value: "process", label: "Process modeling" },
  { value: "design", label: "Software design" },
];

/** The entries of the board menu's groups for what the host offers. */
class MenuEntries {
  readonly #actions: BoardMenuActions;

  constructor(actions: BoardMenuActions) {
    this.#actions = actions;
  }

  static #isBoardLevel(value: string): value is BoardLevel {
    return BOARD_LEVELS.some((level) => level.value === value);
  }

  static #exportEntry(
    id: string,
    label: string,
    action: BoardExport,
    icon?: BoardMenuIcon,
  ): BoardMenuAction {
    return {
      kind: "action",
      id,
      label,
      ...(icon ? { icon } : {}),
      ...(action.shortcut ? { shortcut: action.shortcut } : {}),
      onSelect: () => action.onSelect(),
    };
  }

  #exports(): BoardMenuAction[] {
    const exports = this.#actions.exports;
    const entries = [
      MenuEntries.#exportEntry("export-png", "Export as PNG", exports.png, "file-image"),
      MenuEntries.#exportEntry("export-svg", "Export as SVG", exports.svg, "file-code-corner"),
    ];
    if (exports.transparentPng) {
      entries.push(
        MenuEntries.#exportEntry(
          "export-png-transparent",
          "Export as PNG (4×, transparent)",
          exports.transparentPng,
        ),
      );
    }
    if (exports.json)
      entries.push(MenuEntries.#exportEntry("export-json", "Export as JSON", exports.json));
    if (exports.storm)
      entries.push(MenuEntries.#exportEntry("export-storm", STORM_EXPORT_LABEL, exports.storm));
    return entries;
  }

  #aggregates(): BoardMenuDialog[] {
    const aggregates = this.#actions.aggregates;
    if (!aggregates?.hasAggregates()) return [];
    return [
      {
        kind: "dialog",
        id: "aggregates",
        label: "Aggregates…",
        // It reads the board and selects stickies, which a read-only canvas allows (guide §13.5).
        keepEnabledWhenReadOnly: true,
        onSelect: () => aggregates.showAggregates(),
      },
    ];
  }

  /** The menu groups of the board (guide §5.4): Model, Export with PNG first, Help. */
  menu(): BoardMenu {
    const actions = this.#actions;
    return {
      model: [
        {
          kind: "radio",
          id: "level",
          label: "Level",
          options: BOARD_LEVELS,
          value: () => actions.levels.getLevel(),
          onSelect: (value) => {
            if (MenuEntries.#isBoardLevel(value)) actions.levels.setLevel(value);
          },
        },
        {
          kind: "checkbox",
          id: "type-captions",
          label: "Type captions",
          // A view preference, not board content: it stays usable on a read-only canvas.
          keepEnabledWhenReadOnly: true,
          checked: () => actions.typeCaptions.typeCaptionsVisible(),
          onToggle: (visible) => {
            actions.typeCaptions.setTypeCaptionsVisible(visible);
            actions.onTypeCaptionsToggled?.(visible);
          },
        },
        ...this.#aggregates(),
      ],
      export: this.#exports(),
      help: [
        {
          kind: "dialog",
          id: "keyboard-shortcuts",
          label: "Keyboard shortcuts…",
          icon: "keyboard",
          onSelect: () => actions.showKeyboardShortcuts(),
        },
      ],
    };
  }
}

/** The menu groups of the board (guide §5.4): Model, Export with PNG first, Help. */
export function boardMenu(actions: BoardMenuActions): BoardMenu {
  return new MenuEntries(actions).menu();
}
