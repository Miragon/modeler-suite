/*
 * The story's entries of the chrome menu (guide §5.4), the same in every host. The types mirror
 * the menu groups of `@miragon/modeler-shell` structurally, so an app hands the result to the shell
 * as it is while the renderer never imports the shell.
 */

import type {
  DiagramMenuAction,
  DiagramMenuCheckbox,
  DiagramMenuDialog,
  DiagramMenuIcon,
} from "./menu-entries.js";
import { ModelEntries, type DiagramModelActions } from "./model-entries.js";

export interface DiagramMenu {
  readonly model: readonly (DiagramMenuCheckbox | DiagramMenuDialog)[];
  readonly export: readonly DiagramMenuAction[];
  readonly help: readonly DiagramMenuDialog[];
}

export interface DiagramExport {
  onSelect(): void;
  /** The chip of an app key that runs the same export, e.g. "⌘S". */
  readonly shortcut?: string | undefined;
}

/**
 * The exports a host offers, in the guide's order: PNG first (the more frequent target), then SVG,
 * then the story file itself where the host is not the file (the web app).
 */
export interface DiagramExports {
  readonly png: DiagramExport;
  readonly svg: DiagramExport;
  readonly egn?: DiagramExport | undefined;
}

export interface DiagramMenuActions {
  readonly model: DiagramModelActions;
  readonly exports: DiagramExports;
  showKeyboardShortcuts(): void;
}

/** The label of the story file's export, also its row in the shortcuts dialog's File group. */
export const EGN_EXPORT_LABEL = "Export as EGN";

class ExportEntries {
  constructor(private readonly exports: DiagramExports) {}

  entries(): DiagramMenuAction[] {
    const { png, svg, egn } = this.exports;
    return [
      ExportEntries.#entry("export-png", "Export as PNG", png, "file-image"),
      ExportEntries.#entry("export-svg", "Export as SVG", svg, "file-code-corner"),
      ...(egn ? [ExportEntries.#entry("export-egn", EGN_EXPORT_LABEL, egn)] : []),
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

/** The menu groups of the story (guide §5.4): Model, Export with PNG first, Help. */
export function diagramMenu(actions: DiagramMenuActions): DiagramMenu {
  return {
    model: new ModelEntries(actions.model).entries(),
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
