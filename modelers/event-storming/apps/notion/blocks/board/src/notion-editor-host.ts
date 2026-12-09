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
  type IdeEditorHost,
  type IdeShellOptions,
} from "@miragon/modeler-shell/ide";
import { applyAppearance } from "@miragon/modeler-shell/vscode/webview";
import { resolveBoardRow } from "./board-row.js";
import { connectRowDocumentSync, type TextMerge } from "./row-document-sync.js";

const STATE_PREFIX = "miragon.modeler.";
const LEGEND_KEY = "legendOpen";
const WRITE_DEBOUNCE_MS = 400;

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

function download(name: string, data: string | Blob, mimeType: string): void {
  const blob = typeof data === "string" ? new Blob([data], { type: mimeType }) : data;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * A Notion custom block as an `IdeEditorHost`: the board is the `.storm` text of a row in the
 * bound boards database, kept in step by `connectRowDocumentSync` with the notation's `merge`.
 * Notion keeps no history for the block, so the canvas owns undo.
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
    async connectDocument(_shell, documentOptions) {
      const sync = connectRowDocumentSync({
        row: await resolveBoardRow(),
        importText: documentOptions.importText,
        exportText: documentOptions.exportText,
        canWrite: documentOptions.canWrite,
        merge: options.merge,
        debounceMs: WRITE_DEBOUNCE_MS,
        onError: (message) => console.error(`event-storming-notion: ${message}`),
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
    async saveExport(file) {
      download(file.suggestedName, file.data, file.mimeType);
    },
    notify: (severity, message) =>
      severity === "error" ? console.error(message) : console.warn(message),
  };
}
