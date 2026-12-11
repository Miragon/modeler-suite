import {
  mountShell,
  resolveAppearance,
  type FullScreenOptions,
  type Theme,
} from "@miragon/modeler-shell";
import { withBeforeDestroy, type IdeEditorHost } from "@miragon/modeler-shell/ide";
import { applyAppearance } from "@miragon/modeler-shell/vscode/webview";
import type { BoardSignal } from "./board-signal.js";
import { connectBoardSync, type BoardTextMerge } from "./board-sync.js";
import type { BoardStore } from "./board-store.js";
import type { ConfluenceBridge } from "./confluence-bridge.js";

export interface ConfluenceEditorHostOptions {
  bridge: ConfluenceBridge;
  store: BoardStore;
  merge: BoardTextMerge;
  /** The zoom panel's full screen button: the board opens its modal, the modal closes itself. */
  fullScreen?: FullScreenOptions | undefined;
  /** Realtime between the board's open copies; the poll then only backs it up. */
  signal?: BoardSignal | undefined;
  /** Called with each version this board saved. */
  onSaved?: ((version: number) => void) | undefined;
  saveDelayMs?: number | undefined;
  pollMs?: number | undefined;
}

const STATE_PREFIX = "miragon.modeler.";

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
    // A frame without storage keeps the preference for the session only.
  }
}

/**
 * Follows Confluence's mode: Forge's `view.theme.enable()` writes `data-color-mode` on `<html>`,
 * the harness writes the same attribute.
 */
function connectConfluenceAppearance(themes: readonly Theme[]): () => void {
  const html = document.documentElement;
  const show = (): void => {
    const theme = html.getAttribute("data-color-mode") === "dark" ? "dark" : "light";
    applyAppearance(resolveAppearance({ theme }, themes));
  };
  show();
  const observer = new MutationObserver(show);
  observer.observe(html, { attributes: true, attributeFilter: ["data-color-mode"] });
  return () => observer.disconnect();
}

function download(file: { suggestedName: string; mimeType: string; data: string | Blob }): void {
  const blob =
    typeof file.data === "string" ? new Blob([file.data], { type: file.mimeType }) : file.data;
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement("a"), {
    href: url,
    download: file.suggestedName,
  });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * A Confluence board as an `IdeEditorHost`: the shell on the `ide` host, the board in its
 * `BoardStore`, notifications as Confluence flags. The canvas owns undo, as
 * Confluence keeps no history of the macro's own.
 */
export function confluenceEditorHost(
  options: ConfluenceEditorHostOptions,
): IdeEditorHost & { readonly flush: () => Promise<void> } {
  const { bridge, store } = options;
  const legendOpen = storedValue("legendOpen");
  let flush: (() => Promise<void>) | undefined;
  window.addEventListener("pagehide", () => void flush?.());
  return {
    /** Uploads a pending edit now, before the frame closes. */
    flush: () => flush?.() ?? Promise.resolve(),
    kind: "confluence",
    canvasOwnsHistory: true,
    state: {
      view: undefined,
      legendOpen: typeof legendOpen === "boolean" ? legendOpen : undefined,
      writeLegendOpen: (open) => storeValue("legendOpen", open),
      read: storedValue,
      write: storeValue,
      persistView: () => () => undefined,
    },
    mountShell(root, shellOptions) {
      const disconnectAppearance = connectConfluenceAppearance(shellOptions.themes);
      try {
        const shell = mountShell(root, {
          ...shellOptions,
          host: "ide",
          keyScope: "document",
          fullScreen: options.fullScreen,
        });
        return withBeforeDestroy(shell, disconnectAppearance);
      } catch (error) {
        disconnectAppearance();
        throw error;
      }
    },
    async connectDocument(_shell, documentOptions) {
      const editable = await store.canEdit().catch((error: unknown) => {
        console.warn(
          "event-storming-confluence: permissions unknown, the board stays editable",
          error,
        );
        return true;
      });
      const sync = await connectBoardSync({
        store,
        importText: documentOptions.importText,
        exportText: documentOptions.exportText,
        canWrite: () => editable && documentOptions.canWrite(),
        merge: options.merge,
        signal: options.signal,
        onSaved: options.onSaved,
        saveDelayMs: options.saveDelayMs,
        pollMs: options.pollMs ?? (options.signal ? 60_000 : undefined),
        onConflict: (error, restoreMine) => {
          console.warn("event-storming-confluence: merge conflict", error);
          bridge.showFlag(
            "error",
            "Someone changed the same sticky as you. The board shows their version.",
            { text: "Restore my edit", onClick: restoreMine },
          );
        },
        onSaveFailed: (error) => {
          console.error("event-storming-confluence: save failed", error);
          bridge.showFlag("error", "Couldn't save the board to this page. Check your edit rights.");
        },
      });
      flush = sync.flush;
      const { withExampleInserted } = documentOptions;
      return {
        pushEdit: sync.pushEdit,
        ready: sync.ready,
        imported: sync.idle,
        readOnly: !editable,
        insertExample: () => {
          if (withExampleInserted) sync.replaceDocument(withExampleInserted(""));
        },
        disconnect: sync.disconnect,
      };
    },
    saveExport: async (file) => download(file),
    notify: (severity, message) => bridge.showFlag(severity, message),
  };
}
