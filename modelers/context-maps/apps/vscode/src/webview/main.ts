import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
import "@miragon/modeler-shell/shell.css";
import type { CollaborativeContextMapsModeler } from "@miragon/context-maps-renderer";
import type { ShellHandle } from "@miragon/modeler-shell";
import type { DiagramJsConnection } from "@miragon/modeler-shell/diagram-js";
import { mountIdeEditor } from "@miragon/modeler-shell/ide";
import {
  ExportedBlob,
  vsCodeEditorHost,
  type TypedMessage,
  type VsCodeEditorApi,
} from "@miragon/modeler-shell/vscode/webview";
import type { WebviewToHost } from "../protocol.js";
import { createContextMapEditor, embeddedPng } from "context-maps-ide-editor";

declare const acquireVsCodeApi: () => VsCodeEditorApi;

const api = acquireVsCodeApi();

/**
 * Answers what the extension asks of the webview: the finished PNG.
 */
class HostRequests {
  readonly #api: VsCodeEditorApi;

  constructor(vsCodeApi: VsCodeEditorApi) {
    this.#api = vsCodeApi;
  }

  #post(message: WebviewToHost): void {
    return this.#api.postMessage(message);
  }

  /** The PNG editor asks for the finished PNG once every import queued so far has settled. */
  async #respondPng(id: number): Promise<void> {
    try {
      await (await editor.document).imported();
      const { data, fontFallback } = await embeddedPng(editor.modeler);
      this.#post({
        type: "pngResponse",
        id,
        data: await new ExportedBlob(data).base64(),
        fontFallback,
      });
    } catch (error) {
      console.error("Context Maps PNG render failed", error);
      this.#post({
        type: "pngResponse",
        id,
        error: "Couldn't render the map as PNG. Try again.",
      });
    }
  }

  readonly answer = (message: TypedMessage): void => {
    if (message.type === "requestPng" && typeof message.id === "number")
      void this.#respondPng(message.id);
  };
}

// The extension's messages arrive once the webview is ready, so the handler above never meets an
// editor that is not mounted yet.
const editor = mountIdeEditor(
  vsCodeEditorHost({ onMessage: new HostRequests(api).answer }, api),
  createContextMapEditor(),
);

/** For test pages: the mounted parts, and `ready` once the first `init` import settled. */
export const webview: {
  shell: ShellHandle;
  modeler: CollaborativeContextMapsModeler;
  connection: DiagramJsConnection;
  ready: Promise<void>;
} = editor;
