import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist/wght-italic.css";
import "@fontsource-variable/geist-mono/wght.css";
import "@miragon/modeler-shell/shell.css";
import type { CollaborativeWardleyModeler } from "@miragon/wardley-renderer";
import type { ShellHandle } from "@miragon/modeler-shell";
import type { DiagramJsConnection } from "@miragon/modeler-shell/diagram-js";
import { mountIdeEditor } from "@miragon/modeler-shell/ide";
import {
  vsCodeEditorHost,
  type TypedMessage,
  type VsCodeEditorApi,
} from "@miragon/modeler-shell/vscode/webview";
import type { WebviewToHost } from "../protocol.js";
import { createMapEditor } from "wardley-maps-ide-editor";

declare const acquireVsCodeApi: () => VsCodeEditorApi;

const api = acquireVsCodeApi();

/** The messages the webview posts to the extension. */
class ExtensionChannel {
  readonly #api: VsCodeEditorApi;

  constructor(vsCodeApi: VsCodeEditorApi) {
    this.#api = vsCodeApi;
  }

  post(message: WebviewToHost): void {
    this.#api.postMessage(message);
  }
}

/** The extension's quick picks of a map or a page to link to, each answered by its request id. */
class LinkTargetRequests {
  readonly #channel: ExtensionChannel;
  readonly #pending = new Map<number, (address: string | undefined) => void>();
  #lastRequestId = 0;

  constructor(channel: ExtensionChannel) {
    this.#channel = channel;
  }

  /** The extension's quick pick of a map or a page to link to; undefined when the user cancels. */
  readonly choose = (): Promise<string | undefined> => {
    const requestId = ++this.#lastRequestId;
    return new Promise((resolve) => {
      this.#pending.set(requestId, resolve);
      this.#channel.post({ type: "chooseLinkTarget", requestId });
    });
  };

  readonly answer = (message: TypedMessage): void => {
    if (message.type !== "linkTargetChosen" || typeof message.requestId !== "number") return;
    const resolve = this.#pending.get(message.requestId);
    this.#pending.delete(message.requestId);
    resolve?.(typeof message.address === "string" ? message.address : undefined);
  };
}

const extension = new ExtensionChannel(api);
const linkTargets = new LinkTargetRequests(extension);

const editor = mountIdeEditor(
  vsCodeEditorHost({ onMessage: linkTargets.answer }, api),
  createMapEditor({
    openRelativeLink: (address) => extension.post({ type: "openLink", address }),
    openExternalLink: (address) => extension.post({ type: "openLink", address }),
    chooseLinkTarget: linkTargets.choose,
  }),
);

/** For test pages: the mounted parts, and `ready` once the first `init` import settled. */
export const webview: {
  shell: ShellHandle;
  modeler: CollaborativeWardleyModeler;
  connection: DiagramJsConnection;
  ready: Promise<void>;
} = editor;
