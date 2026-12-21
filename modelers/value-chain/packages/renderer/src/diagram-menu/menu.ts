/*
 * The diagram's entries of the chrome menu (guide §5.4). The types mirror the shell's menu groups
 * structurally, so the renderer never imports the shell.
 */

/** The icons the guide gives these entries (guide §5.14, the shell's common set). */
export type DiagramMenuIcon = "file-image" | "file-code-corner" | "keyboard";

interface DiagramMenuItem {
  readonly id: string;
  readonly label: string;
  readonly icon?: DiagramMenuIcon;
}

export interface DiagramMenuAction extends DiagramMenuItem {
  readonly kind: "action";
  readonly shortcut?: string;
  onSelect(): void;
}

export interface DiagramMenuDialog extends DiagramMenuItem {
  readonly kind: "dialog";
  onSelect(): void;
}

export interface DiagramMenu {
  readonly export: readonly DiagramMenuAction[];
  readonly help: readonly DiagramMenuDialog[];
}

export interface DiagramExport {
  onSelect(): void;
  /** The chip of an app key that runs the same export, e.g. "⌘S". */
  readonly shortcut?: string | undefined;
}

/** The exports a host offers: PNG, SVG, and the document where the host is not the file. */
export interface DiagramExports {
  readonly png: DiagramExport;
  readonly svg: DiagramExport;
  readonly json?: DiagramExport | undefined;
}

export interface DiagramMenuActions {
  readonly exports: DiagramExports;
  showKeyboardShortcuts(): void;
}

/** The label of the JSON export, also its row in the shortcuts dialog's File group. */
export const JSON_EXPORT_LABEL = "Export as JSON";

class ExportEntries {
  constructor(private readonly exports: DiagramExports) {}

  entries(): DiagramMenuAction[] {
    const { png, svg, json } = this.exports;
    return [
      ExportEntries.#entry("export-png", "Export as PNG", png, "file-image"),
      ExportEntries.#entry("export-svg", "Export as SVG", svg, "file-code-corner"),
      ...(json ? [ExportEntries.#entry("export-json", JSON_EXPORT_LABEL, json)] : []),
    ];
  }

  static #entry(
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
}

/** The menu groups of the diagram (guide §5.4): Export with PNG first, Help. */
export function diagramMenu(actions: DiagramMenuActions): DiagramMenu {
  return {
    export: new ExportEntries(actions.exports).entries(),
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
