import type { IdeEditorHost, IdeExportFile } from "../../ide/index.js";
import type { DocumentWebviewMessage, TypedMessage } from "../protocol.js";
import { ExportedBlob } from "./exported-blob.js";
import { connectVsCodePresence } from "./vscode-presence.js";
import { ShellStateStore, type WebviewStateApi } from "./state.js";
import { connectDocumentSync, type DocumentSyncApi } from "./vscode-document-sync.js";
import { mountVsCodeShell } from "./vscode-mount.js";

/** `acquireVsCodeApi()` as far as the editor host uses it. */
export type VsCodeEditorApi = DocumentSyncApi & WebviewStateApi;

export interface VsCodeEditorHostOptions {
  /** The extension's messages the document sync does not handle (a save flush, a PNG request). */
  onMessage?: ((message: TypedMessage) => void) | undefined;
}

declare const acquireVsCodeApi: (() => VsCodeEditorApi) | undefined;

/**
 * The VS Code webview as an `IdeEditorHost`: `mountVsCodeShell` with the problems pill,
 * `connectDocumentSync` with the Command Palette commands, the view and the legend in the webview
 * state, the extension's save dialog for exports (`{ type: "export", format, data }`, a
 * picture in Base64), and the room's peers of `registerModelerEditor`'s `presence` as `presence`.
 * Acquires the VS Code API, so call it once.
 */
export function vsCodeEditorHost(
  options: VsCodeEditorHostOptions = {},
  api: VsCodeEditorApi = acquireVsCodeApi!(),
): IdeEditorHost & { readonly api: VsCodeEditorApi } {
  const store = ShellStateStore.of(api);
  const stored = store.read();
  const post = (message: DocumentWebviewMessage | TypedMessage): void => api.postMessage(message);
  const presence = connectVsCodePresence(api);
  const stateRecord = (): Record<string, unknown> => {
    const state = api.getState();
    return state !== null && typeof state === "object" && !Array.isArray(state)
      ? (state as Record<string, unknown>)
      : {};
  };
  return {
    kind: "vscode",
    api,
    presence,
    canvasOwnsHistory: false,
    state: {
      view: stored.view,
      legendOpen: stored.legendOpen,
      writeLegendOpen: (legendOpen) => store.write({ legendOpen }),
      read: (key) => stateRecord()[key],
      write: (key, value) => api.setState({ ...stateRecord(), [key]: value }),
      persistView: (viewport) => store.persistView(viewport),
    },
    mountShell: (root, shellOptions) =>
      mountVsCodeShell(root, {
        ...shellOptions,
        problems: { onActivate: () => post({ type: "showProblems" }) },
      }),
    async connectDocument(shell, documentOptions) {
      // before the sync posts `ready`, after which the extension posts the peers
      presence.listen();
      const sync = connectDocumentSync({
        api,
        importText: documentOptions.importText,
        exportText: documentOptions.exportText,
        canWrite: documentOptions.canWrite,
        onProblems: (counts) => shell.setProblems(counts),
        commands: documentOptions.commands,
        onMessage: options.onMessage,
      });
      return {
        pushEdit: sync.pushEdit,
        ready: sync.ready,
        imported: sync.imported,
        readOnly: false,
        insertExample: sync.insertExample,
        disconnect() {
          sync.disconnect();
          presence.disconnect();
        },
      };
    },
    async saveExport(file: IdeExportFile) {
      const data =
        typeof file.data === "string" ? file.data : await new ExportedBlob(file.data).base64();
      post({
        type: "export",
        format: file.format,
        data,
        ...(file.fontFallback ? { fontFallback: true } : {}),
      });
    },
    notify: (severity, message) => post({ type: severity, message }),
  };
}
