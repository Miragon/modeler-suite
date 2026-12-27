/*
 * The map's entries of the chrome menu (guide §5.4), the same in every host. The types mirror
 * the menu groups of `@miragon/modeler-shell` structurally, so an app hands the result to the
 * shell as it is while the renderer never imports the shell.
 */

/** The icons the guide gives these entries (guide §5.14, the shell's common set). */
export type MapMenuIcon = "file-image" | "file-code-corner" | "keyboard";

interface MapMenuItem {
  readonly id: string;
  readonly label: string;
  readonly icon?: MapMenuIcon;
  /** Read whenever the menu opens or refreshes; a disabled entry stays focusable. */
  readonly disabled?: () => boolean;
  readonly keepEnabledWhenReadOnly?: boolean;
}

export interface MapMenuAction extends MapMenuItem {
  readonly kind: "action";
  readonly shortcut?: string;
  onSelect(): void;
}

export interface MapMenuDialog extends MapMenuItem {
  readonly kind: "dialog";
  /** The chip of a key that opens the dialog as well, e.g. "?". */
  readonly shortcut?: string;
  onSelect(): void;
}

/** A toggle that keeps the menu open; its check mark carries the state. */
export interface MapMenuCheckbox extends MapMenuItem {
  readonly kind: "checkbox";
  checked(): boolean;
  onToggle(checked: boolean): void;
}

export type MapMenuEntry = MapMenuAction | MapMenuDialog | MapMenuCheckbox;

export interface MapMenu {
  readonly model: readonly MapMenuEntry[];
  readonly export: readonly MapMenuEntry[];
  readonly help: readonly MapMenuEntry[];
}

export interface MapExport {
  onSelect(): void;
  /** The chip of an app key that runs the same export, e.g. "⌘S". */
  readonly shortcut?: string | undefined;
}

/**
 * The exports a host offers, in the guide's order: PNG first (the more frequent target), then
 * SVG, then the variants, then further formats. Only the web app adds the map file itself, which
 * in VS Code is the document.
 */
export interface MapExports {
  readonly png: MapExport;
  readonly svg: MapExport;
  readonly transparentPng?: MapExport | undefined;
  readonly json?: MapExport | undefined;
  readonly wmap?: MapExport | undefined;
}

/** Explore mode as the menu reads and toggles it; the `wardleyExplore` service fits. */
export interface MapMenuExplore {
  isActive(): boolean;
  toggle(): void;
}

export interface MapMenuActions {
  /**
   * Explore mode: the Model group then starts with its "Explore mode" checkbox, and the entries
   * that change the document are disabled while it runs.
   */
  readonly explore?: MapMenuExplore | undefined;
  /** Opens the "Map title…" dialog; without it the Model group has no title entry. */
  mapTitle?: (() => void) | undefined;
  /** Opens the "Map size…" popover. */
  mapSize(): void;
  /** Opens the "X-axis labels…" popover. */
  axisLabels(): void;
  readonly exports: MapExports;
  showKeyboardShortcuts(): void;
  /** The chip of a key the host binds to the shortcuts dialog as well, e.g. "?" in the web app. */
  readonly shortcutsKey?: string | undefined;
}

/** The labels of the export entries, also used by the hosts' commands and notifications. */
export const EXPORT_LABELS = {
  png: "Export as PNG",
  svg: "Export as SVG",
  transparentPng: "Export as PNG (4×, transparent)",
  json: "Export as JSON",
  wmap: "Export as .wmap",
} as const;

/** The export and explore entries of the map menu. */
class MapMenuEntries {
  readonly #actions: MapMenuActions;

  constructor(actions: MapMenuActions) {
    this.#actions = actions;
  }

  static #exportEntry(
    id: string,
    label: string,
    action: MapExport,
    icon?: MapMenuIcon,
  ): MapMenuAction {
    return {
      kind: "action",
      id,
      label,
      ...(icon ? { icon } : {}),
      ...(action.shortcut ? { shortcut: action.shortcut } : {}),
      onSelect: () => action.onSelect(),
    };
  }

  exportEntries(): MapMenuAction[] {
    const exports = this.#actions.exports;
    const entries = [
      MapMenuEntries.#exportEntry("export-png", EXPORT_LABELS.png, exports.png, "file-image"),
      MapMenuEntries.#exportEntry("export-svg", EXPORT_LABELS.svg, exports.svg, "file-code-corner"),
    ];
    if (exports.transparentPng) {
      entries.push(
        MapMenuEntries.#exportEntry(
          "export-png-transparent",
          EXPORT_LABELS.transparentPng,
          exports.transparentPng,
        ),
      );
    }
    if (exports.json)
      entries.push(MapMenuEntries.#exportEntry("export-json", EXPORT_LABELS.json, exports.json));
    if (exports.wmap)
      entries.push(MapMenuEntries.#exportEntry("export-wmap", EXPORT_LABELS.wmap, exports.wmap));
    return entries;
  }

  exploreEntries(): MapMenuCheckbox[] {
    const explore = this.#actions.explore;
    if (!explore) return [];
    const checkbox: MapMenuCheckbox = {
      kind: "checkbox",
      id: "explore-mode",
      label: "Explore mode",
      // Exploring changes only the view, and the checkbox is the way out of it under the host's lock.
      keepEnabledWhenReadOnly: true,
      checked: () => explore.isActive(),
      onToggle: (checked) => {
        if (checked !== explore.isActive()) explore.toggle();
      },
    };
    return [checkbox];
  }
}

/**
 * The menu groups of a map (guide §5.4): Model with the explore mode checkbox where the host offers
 * it, the title dialog where the host offers it and the two popovers (all three change the
 * document, so a read-only canvas and explore mode disable them), Export with PNG first, Help with
 * the shortcuts dialog.
 */
export function mapMenu(actions: MapMenuActions): MapMenu {
  const { explore, mapTitle, shortcutsKey } = actions;
  const changesDocument = explore ? { disabled: () => explore.isActive() } : {};
  const entries = new MapMenuEntries(actions);
  const exploreEntries: MapMenuEntry[] = entries.exploreEntries();
  const titleEntries: MapMenuEntry[] = mapTitle
    ? [
        {
          kind: "dialog",
          id: "map-title",
          label: "Map title…",
          ...changesDocument,
          onSelect: () => mapTitle(),
        },
      ]
    : [];
  return {
    model: [
      ...exploreEntries,
      ...titleEntries,
      {
        kind: "dialog",
        id: "map-size",
        label: "Map size…",
        ...changesDocument,
        onSelect: () => actions.mapSize(),
      },
      {
        kind: "dialog",
        id: "x-axis-labels",
        label: "X-axis labels…",
        ...changesDocument,
        onSelect: () => actions.axisLabels(),
      },
    ],
    export: entries.exportEntries(),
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
