import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
import "@miragon/modeler-shell/shell.css";
import type { CollaborativeTeamTopologiesModeler } from "@miragon/team-topologies-renderer";
import type { ShellHandle } from "@miragon/modeler-shell";
import type { DiagramJsConnection } from "@miragon/modeler-shell/diagram-js";
import { mountIdeEditor, type IdeEditorHandle } from "@miragon/modeler-shell/ide";
import {
  ExportedBlob,
  ShellStateStore,
  vsCodeEditorHost,
  type TypedMessage,
  type VsCodeEditorApi,
} from "@miragon/modeler-shell/vscode/webview";
import type { WebviewToHost } from "../protocol.js";
import { createDiagramEditor, embeddedPng } from "team-topologies-ide-editor";
import { LegacyWebviewState } from "./state.js";

declare const acquireVsCodeApi: () => VsCodeEditorApi;

const api = acquireVsCodeApi();
const legacyLegendOpen = new LegacyWebviewState(api).takeLegendOpen();
const shellState = ShellStateStore.of(api);
if (shellState.read().legendOpen === undefined && legacyLegendOpen !== undefined) {
  shellState.write({ legendOpen: legacyLegendOpen });
}

const definition = createDiagramEditor();

/** The webview's answers to the extension host's requests, from the mounted editor. */
class HostAnswers {
  readonly #editor: IdeEditorHandle<CollaborativeTeamTopologiesModeler>;

  constructor(editor: IdeEditorHandle<CollaborativeTeamTopologiesModeler>) {
    this.#editor = editor;
  }

  static #post(message: WebviewToHost): void {
    api.postMessage(message);
  }

  /** The text editor is about to save: commit a draft (its `edit` goes out first), then answer. */
  async #respondFlush(id: number): Promise<void> {
    const editor = this.#editor;
    await (await editor.document).imported();
    definition.commitPanelDraft(editor.shell);
    HostAnswers.#post({ type: "flushed", id });
  }

  /** Once every queued import has settled; a failure answers `error`, so the host aborts the save. */
  async #respondPng(id: number, includeDraft: boolean): Promise<void> {
    const editor = this.#editor;
    try {
      await (await editor.document).imported();
      if (includeDraft) definition.commitPanelDraft(editor.shell);
      const { data, fontFallback } = await embeddedPng(editor.modeler);
      HostAnswers.#post({
        type: "pngResponse",
        id,
        data: await new ExportedBlob(data).base64(),
        ...(includeDraft && fontFallback ? { fontFallback: true as const } : {}),
      });
    } catch (error) {
      console.error("Team Topologies PNG render failed", error);
      HostAnswers.#post({
        type: "pngResponse",
        id,
        error: "Couldn't render the PNG. Try saving again.",
      });
    }
  }

  answer(message: TypedMessage): void {
    if (typeof message.id !== "number") return;
    if (message.type === "flush") void this.#respondFlush(message.id);
    else if (message.type === "requestPng")
      void this.#respondPng(message.id, message.includeDraft === true);
  }
}

// The extension's messages arrive once the webview is ready, so the handlers above never meet an
// editor that is not mounted yet.
const editor = mountIdeEditor(
  vsCodeEditorHost({ onMessage: (message) => new HostAnswers(editor).answer(message) }, api),
  definition,
);

/** For test pages: the mounted parts, and `ready` once the first `init` import settled. */
export const webview: {
  shell: ShellHandle;
  modeler: CollaborativeTeamTopologiesModeler;
  connection: DiagramJsConnection;
  ready: Promise<void>;
} = editor;
