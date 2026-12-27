// The types mirror the shell's menu groups structurally, so the renderer never imports the shell.

/** The icons the guide gives these entries (guide §5.14, the shell's common set). */
export type DiagramMenuIcon = "file-image" | "file-code-corner" | "keyboard";

interface DiagramMenuItem {
  readonly id: string;
  readonly label: string;
  readonly icon?: DiagramMenuIcon;
  readonly keepEnabledWhenReadOnly?: boolean;
}

export interface DiagramMenuAction extends DiagramMenuItem {
  readonly kind: "action";
  readonly shortcut?: string;
  onSelect(): void;
}

export interface DiagramMenuDialog extends DiagramMenuItem {
  readonly kind: "dialog";
  /** The chip of a key that opens the dialog as well, e.g. "?". */
  readonly shortcut?: string;
  onSelect(): void;
}

export type DiagramMenuEntry = DiagramMenuAction | DiagramMenuDialog;

export interface DiagramMenu {
  readonly model: readonly DiagramMenuEntry[];
  readonly export: readonly DiagramMenuEntry[];
  readonly help: readonly DiagramMenuEntry[];
}

export interface DiagramExport {
  onSelect(): void;
  /** The chip of an app key that runs the same export, e.g. "⌘S". */
  readonly shortcut?: string | undefined;
}

/** PNG first, then SVG, then the document where the host is not the file (the web app). */
export interface DiagramExports {
  readonly png: DiagramExport;
  readonly svg: DiagramExport;
  readonly json?: DiagramExport | undefined;
}

export interface DiagramMenuActions {
  readonly exports: DiagramExports;
  showKeyboardShortcuts(): void;
  /** Opens the "Diagram title…" dialog; without it the Model group has no title entry. */
  editTitle?: (() => void) | undefined;
  /** The chip of a key the host binds to the shortcuts dialog as well, e.g. "?" in the web app. */
  readonly shortcutsKey?: string | undefined;
}

/** The label of the JSON export, also its row in the shortcuts dialog's File group. */
export const JSON_EXPORT_LABEL = "Export as JSON";

/** The key the web app opens the shortcuts dialog with, listed in the dialog's View group. */
export const SHORTCUTS_DIALOG_KEY = "?";

class DiagramMenuGroups {
  readonly #actions: DiagramMenuActions;

  constructor(actions: DiagramMenuActions) {
    this.#actions = actions;
  }

  static #exportEntry(
    id: string,
    label: string,
    action: DiagramExport,
    icon?: DiagramMenuIcon,
  ): DiagramMenuAction {
    return {
      kind: "action",
      id,
      label,
      ...(icon ? { icon } : {}),
      ...(action.shortcut ? { shortcut: action.shortcut } : {}),
      onSelect: () => action.onSelect(),
    };
  }

  groups(): DiagramMenu {
    const actions = this.#actions;
    const { editTitle, exports, shortcutsKey } = actions;
    return {
      model: editTitle
        ? [
            {
              kind: "dialog",
              id: "diagram-title",
              label: "Diagram title…",
              onSelect: () => editTitle(),
            },
          ]
        : [],
      export: [
        DiagramMenuGroups.#exportEntry("export-png", "Export as PNG", exports.png, "file-image"),
        DiagramMenuGroups.#exportEntry(
          "export-svg",
          "Export as SVG",
          exports.svg,
          "file-code-corner",
        ),
        ...(exports.json
          ? [DiagramMenuGroups.#exportEntry("export-json", JSON_EXPORT_LABEL, exports.json)]
          : []),
      ],
      help: [
        {
          kind: "dialog",
          id: "keyboard-shortcuts",
          label: "Keyboard shortcuts…",
          icon: "keyboard",
          ...(shortcutsKey ? { shortcut: shortcutsKey } : {}),
          onSelect: () => actions.showKeyboardShortcuts(),
        },
      ],
    };
  }
}

/** The menu groups (guide §5.4); a read-only canvas disables "Diagram title…". */
export function diagramMenu(actions: DiagramMenuActions): DiagramMenu {
  return new DiagramMenuGroups(actions).groups();
}
