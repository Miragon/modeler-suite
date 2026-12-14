import {
  getContrastMode,
  getTheme,
  subscribeToContrastMode,
  subscribeToTheme,
  type NotionContrastMode,
  type NotionTheme,
} from "@notionhq/custom-blocks/preferences";
import {
  mountShell,
  resolveAppearance,
  type Appearance,
  type ShellHandle,
} from "@miragon/modeler-shell";
import {
  withBeforeDestroy,
  type IdeDocument,
  type IdeEditorHost,
  type IdeShellOptions,
} from "@miragon/modeler-shell/ide";
import { applyAppearance } from "@miragon/modeler-shell/vscode/webview";
import { resolveBoardRow, type BoardRow } from "./board-row.js";
import { connectRowDocumentSync, type TextMerge } from "./row-document-sync.js";

const STATE_PREFIX = "miragon.modeler.";
const LEGEND_KEY = "legendOpen";
const WRITE_DEBOUNCE_MS = 400;
const NOT_CONNECTED =
  "No board to show. Connect a database under Data access in this block's settings.";
const ROW_UNREACHABLE =
  "Couldn't read or save the board in Notion. Check the block's Data access and try again.";

/** What the editor gets when no row holds the board: a locked, empty canvas. */
const unconnectedDocument: IdeDocument = {
  pushEdit: () => undefined,
  ready: Promise.resolve(),
  imported: () => Promise.resolve(),
  readOnly: true,
  insertExample: () => undefined,
  disconnect: () => undefined,
};

function storedValue(key: string): unknown {
  try {
    const raw = localStorage.getItem(STATE_PREFIX + key);
    return raw === null ? undefined : (JSON.parse(raw) as unknown);
  } catch {
    return undefined;
  }
}

function storeValue(key: string, value: unknown): void {
  try {
    localStorage.setItem(STATE_PREFIX + key, JSON.stringify(value));
  } catch {
    // Notion's frame may block storage; the preference then lasts for the session only.
  }
}

function requestedAppearance(theme: NotionTheme, contrast: NotionContrastMode): Appearance {
  return contrast === "high" ? { theme, kontrast: "hoch" } : { theme };
}

function mountNotionShell(root: HTMLElement, options: IdeShellOptions): ShellHandle {
  const show = (): void =>
    applyAppearance(
      resolveAppearance(requestedAppearance(getTheme(), getContrastMode()), options.themes),
    );
  show();
  const stops = [subscribeToTheme(show), subscribeToContrastMode(show)];
  const shell = mountShell(root, { ...options, host: "ide", keyScope: "document" });
  return withBeforeDestroy(shell, () => stops.forEach((stop) => stop()));
}

/**
 * A Notion custom block as an `IdeEditorHost`: the board is the `.storm` text of a row in the
 * bound boards database, kept in step by `connectRowDocumentSync` with the notation's `merge`.
 * Notion keeps no history for the block, so the canvas owns undo, and its sandbox saves no files,
 * so the menu offers no exports.
 */
export function notionEditorHost(options: { merge: TextMerge }): IdeEditorHost {
  const legendOpen = storedValue(LEGEND_KEY);
  return {
    kind: "notion",
    canvasOwnsHistory: true,
    state: {
      view: undefined,
      legendOpen: typeof legendOpen === "boolean" ? legendOpen : undefined,
      writeLegendOpen: (open) => storeValue(LEGEND_KEY, open),
      read: storedValue,
      write: storeValue,
      persistView: () => () => undefined,
    },
    mountShell: mountNotionShell,
    async connectDocument(shell, documentOptions) {
      const showProblem = (text: string): void => shell.setStatus({ severity: "danger", text });
      let row: BoardRow;
      try {
        row = await resolveBoardRow();
      } catch (error) {
        console.error("event-storming-notion: no row for the board", error);
        showProblem(NOT_CONNECTED);
        return unconnectedDocument;
      }
      const sync = connectRowDocumentSync({
        row,
        importText: documentOptions.importText,
        exportText: documentOptions.exportText,
        canWrite: documentOptions.canWrite,
        merge: options.merge,
        debounceMs: WRITE_DEBOUNCE_MS,
        onError: (message) => {
          console.error(`event-storming-notion: ${message}`);
          showProblem(ROW_UNREACHABLE);
        },
      });
      const { withExampleInserted } = documentOptions;
      return {
        pushEdit: sync.pushEdit,
        ready: sync.ready,
        imported: sync.imported,
        readOnly: false,
        insertExample: () => {
          if (withExampleInserted) sync.replaceDocument(withExampleInserted(""));
        },
        disconnect: sync.disconnect,
      };
    },
    savesFiles: false,
    async saveExport() {
      throw new Error("Notion's sandbox lets a custom block neither download nor upload a file.");
    },
    notify: (severity, message) =>
      severity === "error" ? console.error(message) : console.warn(message),
  };
}
