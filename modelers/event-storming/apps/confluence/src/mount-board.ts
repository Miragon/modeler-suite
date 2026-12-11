import "event-storming-ide-editor/zod-jitless";
import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
import "@miragon/modeler-shell/shell.css";
import { mergeStormText } from "@miragon/event-storming-renderer";
import type { FullScreenOptions } from "@miragon/modeler-shell";
import { mountIdeEditor } from "@miragon/modeler-shell/ide";
import { boardEditor } from "event-storming-ide-editor";
import { previewAfterSaves, type BoardPreviewStore } from "./board-preview.js";
import type { BoardSignal } from "./board-signal.js";
import type { BoardStore } from "./board-store.js";
import type { ConfluenceBridge } from "./confluence-bridge.js";
import { confluenceEditorHost } from "./confluence-editor-host.js";

export interface MountBoardOptions {
  bridge: ConfluenceBridge;
  store: BoardStore;
  /** The zoom panel's full screen button; it gets the upload of a pending edit, which the modal needs before it closes. */
  fullScreen?: ((flush: () => Promise<void>) => FullScreenOptions) | undefined;
  signal?: BoardSignal | undefined;
  /** Where the board keeps its picture for page exports, rendered after the saves have settled. */
  preview?: BoardPreviewStore | undefined;
}

/** Mounts the board editor on `store`. */
export function mountBoard(options: MountBoardOptions) {
  const { preview } = options;
  let flush = (): Promise<void> => Promise.resolve();
  let renderPicture = async (): Promise<Blob> => {
    throw new Error("The board is not mounted yet");
  };
  const pictureAfterSaves = preview
    ? previewAfterSaves({ render: () => renderPicture(), store: preview })
    : undefined;
  const host = confluenceEditorHost({
    bridge: options.bridge,
    store: options.store,
    merge: mergeStormText,
    signal: options.signal,
    onSaved: pictureAfterSaves?.saved,
    fullScreen: options.fullScreen?.(() => flush()),
  });
  flush = host.flush;
  const editor = mountIdeEditor(host, boardEditor);
  const png = boardEditor.exports?.["png"];
  renderPicture = async () => {
    if (!png) throw new Error("The board's editor has no PNG export");
    const { data } = await png.produce(editor.modeler);
    return typeof data === "string" ? new Blob([data], { type: "image/png" }) : data;
  };
  return editor;
}
